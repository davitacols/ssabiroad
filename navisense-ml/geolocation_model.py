import io
import os

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from typing import Dict, Optional, Tuple

import gcs_storage
from geocells import GeocellIndex

# Residuals are predicted in local north/east kilometers, normalized by this
# scale so smooth_l1 operates on O(1) values.
RESIDUAL_SCALE_KM = 100.0
KM_PER_DEG = 111.0


class GeolocationEstimator(nn.Module):
    """Geolocation head for unknown buildings.

    Two interchangeable prediction modes share one feature trunk:

    * Sphere regression (num_cells == 0): predict a unit (x, y, z) point and
      train with a great-circle objective. Continuous, no metric distortion,
      no antimeridian discontinuity, but tends to average between far-apart
      candidate regions on small data.
    * Geocell classification + residual (num_cells > 0): classify an adaptive
      H3 cell and regress an in-cell north/east offset. Gives an honest,
      bounded confidence (cell softmax) and avoids cross-region averaging. The
      sphere head is kept as a lightweight auxiliary coordinate prior.
    """

    def __init__(self, embedding_dim=512, num_cells: Optional[int] = None):
        super().__init__()
        self.num_cells = int(num_cells) if num_cells else 0

        # Shared feature extractor. Name preserved so trunk weights from any
        # earlier checkpoint still warm-start across head/mode upgrades.
        self.feature_extractor = nn.Sequential(
            nn.Linear(embedding_dim, 256),
            nn.ReLU(),
            nn.Dropout(0.3),
            nn.Linear(256, 128),
            nn.ReLU(),
            nn.Dropout(0.2),
            nn.Linear(128, 64),
            nn.ReLU(),
        )

        # Unit-sphere coordinate head (primary in sphere mode, auxiliary prior
        # in geocell mode). Name preserved for checkpoint continuity.
        self.coord_head = nn.Linear(64, 3)

        # Confidence estimation head (name preserved for checkpoint continuity).
        self.confidence_head = nn.Sequential(
            nn.Linear(64, 32),
            nn.ReLU(),
            nn.Linear(32, 1),
            nn.Sigmoid(),
        )

        if self.num_cells > 0:
            self.cell_head = nn.Linear(64, self.num_cells)
            self.residual_head = nn.Linear(64, self.num_cells * 2)

    def forward(self, x) -> Dict[str, torch.Tensor]:
        features = self.feature_extractor(x)
        xyz = F.normalize(self.coord_head(features), dim=-1)  # unit vector on the sphere
        z = xyz[:, 2:3].clamp(-1 + 1e-6, 1 - 1e-6)
        lat = torch.rad2deg(torch.asin(z))
        lng = torch.rad2deg(torch.atan2(xyz[:, 1:2], xyz[:, 0:1]))

        out: Dict[str, torch.Tensor] = {
            "lat": lat,
            "lng": lng,
            "xyz": xyz,
            "confidence": self.confidence_head(features),
        }
        if self.num_cells > 0:
            out["cell_logits"] = self.cell_head(features)
            out["residuals"] = self.residual_head(features).view(-1, self.num_cells, 2)
        return out


class GeolocationPredictor:
    def __init__(self, device="cpu", embedding_dim: int = 512):
        self.device = device
        self.embedding_dim = int(embedding_dim)
        self.confidence_loss_fn = nn.BCELoss()
        self.confidence_scale_km = float(os.getenv("GEOLOCATION_CONFIDENCE_SCALE_KM", "25"))
        self.confidence_loss_weight = float(os.getenv("GEOLOCATION_CONFIDENCE_LOSS_WEIGHT", "0.25"))
        self.confidence_success_km = float(os.getenv("GEOLOCATION_CONFIDENCE_SUCCESS_KM", "25"))
        self.confidence_gate = float(os.getenv("GEOLOCATION_CONFIDENCE_GATE", "0.5"))
        self.confidence_calibration: Dict[str, float] = {
            "gate": self.confidence_gate,
            "success_km": self.confidence_success_km,
        }

        # Geocell loss weights and inference fan-out
        self.residual_loss_weight = float(os.getenv("GEOLOCATION_RESIDUAL_LOSS_WEIGHT", "0.5"))
        self.sphere_aux_loss_weight = float(os.getenv("GEOLOCATION_SPHERE_AUX_LOSS_WEIGHT", "0.3"))
        self.top_k_cells = int(os.getenv("GEOLOCATION_TOPK_CELLS", "5"))

        # Artifact locations
        self.model_path = os.getenv("GEOLOCATION_MODEL_PATH", "geolocation_model.pth")
        self.artifact_key = os.getenv(
            "GEOLOCATION_MODEL_S3_KEY",
            "navisense-ml-artifacts/geolocation_model.pth",
        )
        self.geocells_path = os.getenv("NAVISENSE_GEOCELLS_PATH", "geocells.json")
        self.geocells_key = os.getenv("GEOCELLS_S3_KEY", "navisense-ml-artifacts/geocells.json")
        self.artifact_bucket = self._resolve_bucket()

        # Resolve mode from geocell availability
        self.geocells = self._load_geocells()
        self.num_cells = self.geocells.num_cells if self.geocells else 0
        self.mode = "geocell" if self.num_cells > 0 else "sphere"
        self.cell_centers = (
            torch.tensor(self.geocells.centers, dtype=torch.float32, device=device)
            if self.geocells
            else None
        )

        self.model = GeolocationEstimator(self.embedding_dim, num_cells=self.num_cells).to(device)
        self.model.eval()
        self.optimizer = torch.optim.Adam(self.model.parameters(), lr=0.001)
        self.load_model()
        print(f"Geolocation predictor initialized in '{self.mode}' mode (num_cells={self.num_cells})")

    def _resolve_bucket(self):
        try:
            return gcs_storage.artifacts_bucket() if gcs_storage.is_available() else None
        except Exception:
            return None

    def _load_geocells(self) -> Optional[GeocellIndex]:
        payload = None
        if self.artifact_bucket and self.geocells_key:
            try:
                payload = gcs_storage.download_bytes(self.geocells_key, bucket=self.artifact_bucket)
                print("Geocell partition loaded from GCS")
            except Exception as e:
                msg = str(e)
                if not any(token in msg for token in ("404", "Not Found", "No such object")):
                    print(f"Failed to load geocells from GCS: {e}")

        if payload is None and os.path.exists(self.geocells_path):
            with open(self.geocells_path, "rb") as handle:
                payload = handle.read()
            print("Geocell partition loaded from local artifact")

        if payload is None:
            print("No geocell partition found; geolocation head running in sphere mode")
            return None

        try:
            geocells = GeocellIndex.from_bytes(payload)
            if geocells.num_cells <= 0:
                return None
            return geocells
        except Exception as e:
            print(f"Failed to parse geocell partition; falling back to sphere mode: {e}")
            return None

    def reset_model(self):
        """Reinitialize the head before a clean retrain (keeps current mode)."""
        self.model = GeolocationEstimator(self.embedding_dim, num_cells=self.num_cells).to(self.device)
        self.model.eval()
        self.optimizer = torch.optim.Adam(self.model.parameters(), lr=0.001)
        self.confidence_gate = float(os.getenv("GEOLOCATION_CONFIDENCE_GATE", "0.5"))
        self.confidence_calibration = {
            "gate": self.confidence_gate,
            "success_km": self.confidence_success_km,
        }

    def predict(self, embedding: np.ndarray) -> Tuple[float, float, float]:
        """Predict lat/lng from an image embedding with confidence."""
        with torch.no_grad():
            emb_tensor = torch.FloatTensor(embedding).unsqueeze(0).to(self.device)
            out = self.model(emb_tensor)

            if self.mode == "geocell" and "cell_logits" in out and self.cell_centers is not None:
                probabilities = torch.softmax(out["cell_logits"][0], dim=-1)
                k = min(self.top_k_cells, probabilities.numel())
                top_probabilities, top_indices = probabilities.topk(k)

                centers = self.cell_centers[top_indices]          # (k, 2) lat/lng
                residuals = out["residuals"][0][top_indices]      # (k, 2) normalized north/east
                north_km = residuals[:, 0] * RESIDUAL_SCALE_KM
                east_km = residuals[:, 1] * RESIDUAL_SCALE_KM
                center_lat = centers[:, 0]
                center_lng = centers[:, 1]
                cos_lat = torch.cos(torch.deg2rad(center_lat)).clamp(min=1e-3)

                lat_candidates = center_lat + (north_km / KM_PER_DEG)
                lng_candidates = center_lng + (east_km / (KM_PER_DEG * cos_lat))

                weights = top_probabilities / top_probabilities.sum().clamp(min=1e-8)
                lat = float((weights * lat_candidates).sum())
                lng = float((weights * lng_candidates).sum())
                lat = max(-90.0, min(90.0, lat))
                lng = ((lng + 180.0) % 360.0) - 180.0  # wrap into [-180, 180)
                confidence = float(top_probabilities[0])  # honest, bounded cell probability
                return lat, lng, confidence

            return float(out["lat"][0]), float(out["lng"][0]), float(out["confidence"][0])

    def _distance_km_tensor(self, pred_lat, pred_lng, true_lat, true_lng) -> torch.Tensor:
        pred_lat_rad = torch.deg2rad(pred_lat)
        pred_lng_rad = torch.deg2rad(pred_lng)
        true_lat_rad = torch.deg2rad(true_lat)
        true_lng_rad = torch.deg2rad(true_lng)

        dlat = true_lat_rad - pred_lat_rad
        dlng = true_lng_rad - pred_lng_rad
        a = (
            torch.sin(dlat / 2) ** 2
            + torch.cos(pred_lat_rad) * torch.cos(true_lat_rad) * torch.sin(dlng / 2) ** 2
        )
        a = torch.clamp(a, 0.0, 1.0)
        c = 2 * torch.atan2(torch.sqrt(a), torch.sqrt(torch.clamp(1 - a, min=1e-8)))
        return 6371.0 * c

    def _confidence_target(self, error_km: torch.Tensor) -> torch.Tensor:
        target = torch.exp(-error_km / max(self.confidence_scale_km, 1.0))
        return torch.clamp(target, 0.0, 1.0)

    @staticmethod
    def _latlng_to_unit_vector(lat_deg: torch.Tensor, lng_deg: torch.Tensor) -> torch.Tensor:
        lat_rad = torch.deg2rad(lat_deg)
        lng_rad = torch.deg2rad(lng_deg)
        return torch.stack(
            [
                torch.cos(lat_rad) * torch.cos(lng_rad),
                torch.cos(lat_rad) * torch.sin(lng_rad),
                torch.sin(lat_rad),
            ],
            dim=-1,
        )

    def _sphere_loss(self, pred_xyz, true_lat_deg, true_lng_deg) -> torch.Tensor:
        """Cosine-distance objective on the unit sphere: monotonic in
        great-circle distance and smooth at the target (unlike arccos)."""
        true_xyz = self._latlng_to_unit_vector(true_lat_deg, true_lng_deg)
        cos_sim = (pred_xyz * true_xyz).sum(dim=-1).clamp(-1 + 1e-6, 1 - 1e-6)
        return (1.0 - cos_sim).mean()

    def _compute_loss(self, embeddings: torch.Tensor, lat_col: torch.Tensor, lng_col: torch.Tensor) -> torch.Tensor:
        """Mode-aware training loss for a batch.

        lat_col / lng_col are (N, 1) degree tensors.
        """
        out = self.model(embeddings)
        true_lat = lat_col.squeeze(1)
        true_lng = lng_col.squeeze(1)

        # error_km drives only the detached confidence target, never the
        # location gradient, so asin/atan2/haversine stay out of backprop.
        error_km = self._distance_km_tensor(
            out["lat"].squeeze(1), out["lng"].squeeze(1), true_lat, true_lng
        )
        conf_target = self._confidence_target(error_km).unsqueeze(1).detach()
        conf_loss = self.confidence_loss_fn(out["confidence"], conf_target)
        sphere_loss = self._sphere_loss(out["xyz"], true_lat, true_lng)

        if self.mode == "geocell" and "cell_logits" in out and self.cell_centers is not None:
            targets = [
                self.geocells.assign(float(la), float(lo))
                for la, lo in zip(true_lat.tolist(), true_lng.tolist())
            ]
            target_tensor = torch.tensor(
                [t if t is not None else -1 for t in targets],
                dtype=torch.long,
                device=self.device,
            )
            valid = target_tensor >= 0

            if valid.any():
                batch_indices = torch.arange(target_tensor.numel(), device=self.device)[valid]
                cell_indices = target_tensor[valid]

                cell_loss = F.cross_entropy(out["cell_logits"][valid], cell_indices)

                predicted_residuals = out["residuals"][batch_indices, cell_indices]  # (M, 2)
                centers = self.cell_centers[cell_indices]                            # (M, 2)
                valid_lat = true_lat[valid]
                valid_lng = true_lng[valid]
                north_km = (valid_lat - centers[:, 0]) * KM_PER_DEG
                east_km = (valid_lng - centers[:, 1]) * KM_PER_DEG * torch.cos(torch.deg2rad(centers[:, 0]))
                residual_target = torch.stack(
                    [north_km / RESIDUAL_SCALE_KM, east_km / RESIDUAL_SCALE_KM], dim=-1
                )
                residual_loss = F.smooth_l1_loss(predicted_residuals, residual_target)

                return (
                    cell_loss
                    + (self.residual_loss_weight * residual_loss)
                    + (self.sphere_aux_loss_weight * sphere_loss)
                    + (self.confidence_loss_weight * conf_loss)
                )

            # No sample fell inside the trained footprint: train the priors only.
            return (self.sphere_aux_loss_weight * sphere_loss) + (self.confidence_loss_weight * conf_loss)

        return sphere_loss + (self.confidence_loss_weight * conf_loss)

    def train_step(self, embedding: np.ndarray, lat: float, lng: float):
        """Update the model with a single verified location."""
        self.model.train()
        emb_tensor = torch.FloatTensor(embedding).unsqueeze(0).to(self.device)
        lat_col = torch.FloatTensor([[lat]]).to(self.device)
        lng_col = torch.FloatTensor([[lng]]).to(self.device)

        total_loss = self._compute_loss(emb_tensor, lat_col, lng_col)

        self.optimizer.zero_grad()
        total_loss.backward()
        self.optimizer.step()
        self.model.eval()

        if np.random.random() < 0.1:  # opportunistic checkpoint
            self.save_model()
        return float(total_loss.item())

    def batch_train(self, embeddings: list, latitudes: list, longitudes: list, epochs: int = 10):
        """Train on a batch of data."""
        if not embeddings:
            return 0.0

        self.model.train()
        embeddings_tensor = torch.FloatTensor(embeddings).to(self.device)
        latitudes_tensor = torch.FloatTensor(latitudes).unsqueeze(1).to(self.device)
        longitudes_tensor = torch.FloatTensor(longitudes).unsqueeze(1).to(self.device)

        total_loss = torch.tensor(0.0)
        for epoch in range(epochs):
            total_loss = self._compute_loss(embeddings_tensor, latitudes_tensor, longitudes_tensor)
            self.optimizer.zero_grad()
            total_loss.backward()
            self.optimizer.step()
            if epoch % 5 == 0:
                print(f"Epoch {epoch}, Loss: {total_loss.item():.4f}")

        self.model.eval()
        self.save_model()
        return float(total_loss.item())

    def calibrate_confidence(self, validation_embeddings, validation_lats, validation_lngs) -> Optional[dict]:
        if not validation_embeddings:
            return None

        raw_confidences = []
        labels = []
        errors = []

        with torch.no_grad():
            for emb, true_lat, true_lng in zip(validation_embeddings, validation_lats, validation_lngs):
                pred_lat, pred_lng, raw_confidence = self.predict(emb)
                error_km = self._haversine_km(pred_lat, pred_lng, true_lat, true_lng)
                raw_confidences.append(raw_confidence)
                labels.append(error_km <= self.confidence_success_km)
                errors.append(error_km)

        best_threshold = self.confidence_gate
        best_score = -1.0
        for threshold in np.linspace(0.05, 0.95, 19):
            predictions = [value >= threshold for value in raw_confidences]
            tp = sum(p and l for p, l in zip(predictions, labels))
            fp = sum(p and not l for p, l in zip(predictions, labels))
            fn = sum((not p) and l for p, l in zip(predictions, labels))
            precision = tp / (tp + fp) if (tp + fp) else 0.0
            recall = tp / (tp + fn) if (tp + fn) else 0.0
            f1 = 2 * precision * recall / (precision + recall) if (precision + recall) else 0.0
            if f1 > best_score:
                best_score = f1
                best_threshold = float(threshold)

        self.confidence_gate = best_threshold
        self.confidence_calibration = {
            "gate": self.confidence_gate,
            "success_km": self.confidence_success_km,
            "f1": float(best_score),
            "average_error_km": float(np.mean(errors)) if errors else 0.0,
            "median_error_km": float(np.median(errors)) if errors else 0.0,
        }
        self.save_model()
        return dict(self.confidence_calibration)

    def save_model(self):
        """Save model weights to disk and (when configured) S3."""
        try:
            checkpoint = {
                "architecture": "geocell-v1" if self.mode == "geocell" else "sphere-xyz-v1",
                "num_cells": self.num_cells,
                "model_state_dict": self.model.state_dict(),
                "optimizer_state_dict": self.optimizer.state_dict(),
                "embedding_dim": self.embedding_dim,
                "confidence_gate": self.confidence_gate,
                "confidence_scale_km": self.confidence_scale_km,
                "confidence_success_km": self.confidence_success_km,
                "confidence_calibration": self.confidence_calibration,
            }

            with open(self.model_path, "wb") as f:
                torch.save(checkpoint, f)

            if self.artifact_bucket:
                buffer = io.BytesIO()
                torch.save(checkpoint, buffer)
                gcs_storage.upload_bytes(
                    self.artifact_key,
                    buffer.getvalue(),
                    content_type="application/octet-stream",
                    bucket=self.artifact_bucket,
                )
        except Exception as e:
            print(f"Failed to save model: {e}")

    def load_model(self):
        """Load model weights if available, tolerating mode/architecture changes."""
        try:
            checkpoint_bytes = None

            if self.artifact_bucket:
                try:
                    checkpoint_bytes = gcs_storage.download_bytes(
                        self.artifact_key, bucket=self.artifact_bucket
                    )
                    print("Geolocation model loaded from GCS checkpoint")
                except Exception as e:
                    msg = str(e)
                    if not any(token in msg for token in ("404", "Not Found", "No such object")):
                        print(f"Failed to load geolocation model from GCS: {e}")

            if checkpoint_bytes is None and os.path.exists(self.model_path):
                with open(self.model_path, "rb") as f:
                    checkpoint_bytes = f.read()
                print("Geolocation model loaded from local checkpoint")

            if checkpoint_bytes is None:
                return

            checkpoint = torch.load(io.BytesIO(checkpoint_bytes), map_location=self.device)
            checkpoint_embedding_dim = int(checkpoint.get("embedding_dim", self.embedding_dim))
            if checkpoint_embedding_dim != self.embedding_dim:
                print(
                    "Skipping geolocation checkpoint because the embedding dimension changed: "
                    f"{checkpoint_embedding_dim} -> {self.embedding_dim}"
                )
                return

            checkpoint_architecture = checkpoint.get("architecture")
            checkpoint_cells = int(checkpoint.get("num_cells", 0))

            # strict=False lets shared modules (feature_extractor, coord_head,
            # confidence_head) warm-start across mode/cell-count changes while
            # the cell/residual heads reinitialize when the partition differs.
            load_result = self.model.load_state_dict(checkpoint["model_state_dict"], strict=False)
            if load_result.missing_keys or load_result.unexpected_keys:
                print(
                    "Geolocation checkpoint loaded with compatibility adjustments "
                    f"(architecture={checkpoint_architecture or 'legacy'}, "
                    f"num_cells={checkpoint_cells} -> {self.num_cells}): "
                    f"missing={load_result.missing_keys}, unexpected={load_result.unexpected_keys}"
                )

            optimizer_compatible = (
                checkpoint_architecture in {"geocell-v1", "sphere-xyz-v1"}
                and checkpoint_cells == self.num_cells
            )
            if optimizer_compatible:
                try:
                    self.optimizer.load_state_dict(checkpoint["optimizer_state_dict"])
                except Exception as optimizer_error:
                    print(f"Skipping incompatible optimizer state: {optimizer_error}")
            else:
                print(
                    "Geolocation optimizer state skipped: checkpoint architecture/cell-count "
                    "changed; affected heads will retrain on the next /retrain."
                )

            self.confidence_gate = float(checkpoint.get("confidence_gate", self.confidence_gate))
            self.confidence_scale_km = float(checkpoint.get("confidence_scale_km", self.confidence_scale_km))
            self.confidence_success_km = float(checkpoint.get("confidence_success_km", self.confidence_success_km))
            self.confidence_calibration = checkpoint.get(
                "confidence_calibration",
                {"gate": self.confidence_gate, "success_km": self.confidence_success_km},
            )
        except Exception as e:
            print(f"Failed to load model: {e}")

    @staticmethod
    def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
        lat1_rad = np.radians(lat1)
        lng1_rad = np.radians(lng1)
        lat2_rad = np.radians(lat2)
        lng2_rad = np.radians(lng2)

        dlat = lat2_rad - lat1_rad
        dlng = lng2_rad - lng1_rad
        a = (
            np.sin(dlat / 2) ** 2
            + np.cos(lat1_rad) * np.cos(lat2_rad) * np.sin(dlng / 2) ** 2
        )
        c = 2 * np.arctan2(np.sqrt(a), np.sqrt(1 - a))
        return float(6371.0 * c)

    def evaluate_accuracy(self, test_embeddings: list, test_lats: list, test_lngs: list) -> dict:
        """Evaluate model accuracy on test data."""
        self.model.eval()
        errors = []
        predictions = []

        with torch.no_grad():
            for emb, true_lat, true_lng in zip(test_embeddings, test_lats, test_lngs):
                pred_lat, pred_lng, confidence = self.predict(emb)
                distance_error = self._haversine_km(pred_lat, pred_lng, true_lat, true_lng)
                errors.append(distance_error)
                predictions.append({
                    "predicted": [pred_lat, pred_lng],
                    "actual": [true_lat, true_lng],
                    "error_km": distance_error,
                    "confidence": confidence,
                })

        avg_error = float(np.mean(errors)) if errors else 0.0
        median_error = float(np.median(errors)) if errors else 0.0
        within_1km = float(np.mean([error <= 1.0 for error in errors])) if errors else 0.0
        within_10km = float(np.mean([error <= 10.0 for error in errors])) if errors else 0.0
        within_50km = float(np.mean([error <= 50.0 for error in errors])) if errors else 0.0

        return {
            "average_error_km": avg_error,
            "median_error_km": median_error,
            "total_samples": len(test_embeddings),
            "within_1km": within_1km,
            "within_10km": within_10km,
            "within_50km": within_50km,
            "predictions": predictions[:5],
        }
