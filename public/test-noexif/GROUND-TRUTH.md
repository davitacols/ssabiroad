# No-EXIF test set — ground truth (do not peek before testing)

Each image is a GPS-bearing original from `public/buildings/` with **all EXIF stripped**. Run it through the scanner: the metadata path is dead, so the result must come from OCR, retrieval, or scene reasoning. Grade the returned location against the true coordinate below.

| Test image | True coords | Map | EXIF stripped |
| --- | --- | --- | --- |
| test-01.jpg | 51.48689, -0.07316 | https://www.google.com/maps?q=51.4868892,-0.0731562 | yes |
| test-02.jpg | 51.48265, -0.61061 | https://www.google.com/maps?q=51.482647,-0.6106087 | yes |
| test-03.jpg | 51.50656, -0.14343 | https://www.google.com/maps?q=51.5065564,-0.1434347 | yes |
| test-04.jpg | 51.48706, -0.09480 | https://www.google.com/maps?q=51.487059899722226,-0.0947978 | yes |
| test-05.jpg | 51.48702, -0.09483 | https://www.google.com/maps?q=51.48701739972223,-0.0948331 | yes |
| test-06.jpg | 9.04140, 7.51512 | https://www.google.com/maps?q=9.0414037,7.515118499722222 | yes |
| test-07.jpg | 6.45454, 3.46955 | https://www.google.com/maps?q=6.454536899722222,3.4695483 | yes |

_Generated 2026-06-01 from public/buildings/ originals._
