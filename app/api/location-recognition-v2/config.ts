// Configuration for enhanced location recognition

export const AI_CONFIG = {
  // Vision API settings (optimized for speed and accuracy)
  vision: {
    timeout: 45000, // 45 seconds for comprehensive analysis
    maxResults: {
      labels: 10,
      landmarks: 5,
      logos: 5,
      texts: 20
    },
    features: [
      'TEXT_DETECTION',
      'LANDMARK_DETECTION', 
      'LABEL_DETECTION',
      'LOGO_DETECTION'
    ],
    // Confidence thresholds for different detection types
    confidenceThresholds: {
      landmark: 0.7,
      logo: 0.5,
      business: 0.6,
      address: 0.5
    }
  },
  
  // Claude AI settings (optimized)
  claude: {
    model: process.env.ANTHROPIC_LOCATION_MODEL || 'claude-haiku-4-5',
    maxTokens: 200,
    timeout: 90000 // 90 seconds
  },
  
  // Places API settings (optimized)
  places: {
    timeout: 8000, // 8 seconds
    fields: 'name,formatted_address,geometry,place_id'
  },

  // NaviSense ML retrieval service
  navisense: {
    timeout: 30000, // 30 seconds
    acceptThreshold: 0.85, // minimum confidence to accept a NaviSense result
    verifyExactMatch: process.env.NAVISENSE_VERIFY_EXACT_MATCH !== 'false', // cross-check exact matches against the storefront sign
  },
  
  // Confidence thresholds for different recognition methods
  confidence: {
    exifGPS: 0.95,
    exifBinary: 0.9,
    aiLandmark: 0.8,
    aiLogo: 0.75,
    aiTextBusiness: 0.7,
    aiTextAddress: 0.65,
    claudeAI: 0.6,
    deviceFallback: 0.4,
    minimum: 0.3
  },
  
  // Cache settings
  cache: {
    ttl: 300, // 5 minutes
    visionResults: 600, // 10 minutes for vision results
    placeDetails: 1800 // 30 minutes for place details
  }
};

// Helper function to get config values
export function getAIConfig(path: string, defaultValue?: any) {
  const keys = path.split('.');
  let value = AI_CONFIG;
  
  for (const key of keys) {
    value = value[key as keyof typeof value];
    if (value === undefined) {
      return defaultValue;
    }
  }
  
  return value;
}
