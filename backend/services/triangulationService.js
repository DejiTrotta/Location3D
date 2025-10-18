import { GoogleMapsService } from './googleMapsService.js';

export class TriangulationService {
  constructor() {
    this.googleMapsService = new GoogleMapsService();
  }

  /**
   * Calculate the estimated position of the target using triangulation
   * @param {Array} sightLines - Array of sight line observations
   * @returns {Object} Triangulation result with estimated position and confidence
   */
  async calculatePosition(sightLines) {
    try {
      if (sightLines.length < 2) {
        return {
          success: false,
          error: 'At least 2 sight lines required for triangulation',
          confidence: 0
        };
      }

      // Filter sight lines where target was found
      const validSightLines = sightLines.filter(sight => 
        sight.analysis && sight.analysis.targetFound && sight.analysis.confidence > 30
      );

      if (validSightLines.length < 2) {
        return {
          success: false,
          error: 'Insufficient valid sight lines for triangulation',
          confidence: 0,
          validSightLines: validSightLines.length
        };
      }

      // Calculate intersection points using bearing and distance
      const intersections = [];
      
      for (let i = 0; i < validSightLines.length; i++) {
        for (let j = i + 1; j < validSightLines.length; j++) {
          const intersection = this.calculateIntersection(
            validSightLines[i],
            validSightLines[j]
          );
          
          if (intersection) {
            intersections.push({
              ...intersection,
              sightLine1: validSightLines[i].id,
              sightLine2: validSightLines[j].id
            });
          }
        }
      }

      if (intersections.length === 0) {
        return {
          success: false,
          error: 'No valid intersections found',
          confidence: 0
        };
      }

      // Calculate weighted average of intersections
      const estimatedPosition = this.calculateWeightedAverage(intersections);
      
      // Calculate confidence based on intersection spread and sight line quality
      const confidence = this.calculateConfidence(intersections, validSightLines);

      // Get nearby places for context
      let nearbyPlaces = [];
      try {
        nearbyPlaces = await this.googleMapsService.getNearbyPlaces({
          latitude: estimatedPosition.latitude,
          longitude: estimatedPosition.longitude,
          radius: 200 // 200m radius
        });
      } catch (error) {
        console.warn('Failed to get nearby places:', error.message);
      }

      return {
        success: true,
        estimatedPosition: {
          latitude: estimatedPosition.latitude,
          longitude: estimatedPosition.longitude,
          altitude: estimatedPosition.altitude || 0
        },
        confidence: confidence,
        intersections: intersections,
        sightLinesUsed: validSightLines.length,
        totalSightLines: sightLines.length,
        nearbyPlaces: nearbyPlaces.slice(0, 5), // Top 5 nearby places
        accuracy: this.calculateAccuracy(intersections),
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      console.error('Error in triangulation:', error);
      return {
        success: false,
        error: error.message,
        confidence: 0
      };
    }
  }

  /**
   * Calculate intersection point between two sight lines
   */
  calculateIntersection(sightLine1, sightLine2) {
    try {
      const loc1 = sightLine1.location;
      const loc2 = sightLine2.location;
      
      // Extract bearing and distance from analysis
      const bearing1 = this.extractBearing(sightLine1.analysis);
      const bearing2 = this.extractBearing(sightLine2.analysis);
      
      const distance1 = this.extractDistance(sightLine1.analysis);
      const distance2 = this.extractDistance(sightLine2.analysis);

      if (!bearing1 || !bearing2 || !distance1 || !distance2) {
        return null;
      }

      // Convert to radians
      const lat1 = this.toRadians(loc1.latitude);
      const lon1 = this.toRadians(loc1.longitude);
      const lat2 = this.toRadians(loc2.latitude);
      const lon2 = this.toRadians(loc2.longitude);
      
      const bearing1Rad = this.toRadians(bearing1);
      const bearing2Rad = this.toRadians(bearing2);

      // Calculate intersection using spherical geometry
      const dLon = lon2 - lon1;
      const y = Math.sin(dLon) * Math.cos(lat2);
      const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
      
      const bearing = Math.atan2(y, x);
      const distance = this.calculateDistance(loc1, loc2);

      // Calculate intersection point
      const intersectionLat = this.toDegrees(Math.asin(
        Math.sin(lat1) * Math.cos(distance / 6371000) +
        Math.cos(lat1) * Math.sin(distance / 6371000) * Math.cos(bearing1Rad)
      ));

      const intersectionLon = this.toDegrees(lon1 + Math.atan2(
        Math.sin(bearing1Rad) * Math.sin(distance / 6371000) * Math.cos(lat1),
        Math.cos(distance / 6371000) - Math.sin(lat1) * Math.sin(this.toRadians(intersectionLat))
      ));

      return {
        latitude: intersectionLat,
        longitude: intersectionLon,
        altitude: (loc1.altitude + loc2.altitude) / 2,
        confidence: Math.min(sightLine1.analysis.confidence, sightLine2.analysis.confidence),
        distance1: distance1,
        distance2: distance2,
        bearing1: bearing1,
        bearing2: bearing2
      };
    } catch (error) {
      console.error('Error calculating intersection:', error);
      return null;
    }
  }

  /**
   * Extract bearing from analysis text
   */
  extractBearing(analysis) {
    if (!analysis || !analysis.location) return null;
    
    const location = analysis.location.toLowerCase();
    
    // Look for directional keywords
    if (location.includes('north') || location.includes('n ')) return 0;
    if (location.includes('northeast') || location.includes('ne ')) return 45;
    if (location.includes('east') || location.includes('e ')) return 90;
    if (location.includes('southeast') || location.includes('se ')) return 135;
    if (location.includes('south') || location.includes('s ')) return 180;
    if (location.includes('southwest') || location.includes('sw ')) return 225;
    if (location.includes('west') || location.includes('w ')) return 270;
    if (location.includes('northwest') || location.includes('nw ')) return 315;
    
    // Look for "left", "right", "center" relative to camera heading
    if (location.includes('left')) return 270; // Assume left means west
    if (location.includes('right')) return 90; // Assume right means east
    if (location.includes('center')) return 0; // Assume center means forward
    
    return null;
  }

  /**
   * Extract distance from analysis text
   */
  extractDistance(analysis) {
    if (!analysis || !analysis.distance) return null;
    
    // If distance is already a number, return it
    if (typeof analysis.distance === 'number') {
      return analysis.distance;
    }
    
    // Try to extract number from text
    const distanceText = analysis.distance.toString();
    const match = distanceText.match(/(\d+(?:\.\d+)?)/);
    
    return match ? parseFloat(match[1]) : null;
  }

  /**
   * Calculate weighted average of intersection points
   */
  calculateWeightedAverage(intersections) {
    let totalWeight = 0;
    let weightedLat = 0;
    let weightedLon = 0;
    let weightedAlt = 0;

    intersections.forEach(intersection => {
      const weight = intersection.confidence / 100;
      totalWeight += weight;
      weightedLat += intersection.latitude * weight;
      weightedLon += intersection.longitude * weight;
      weightedAlt += (intersection.altitude || 0) * weight;
    });

    return {
      latitude: weightedLat / totalWeight,
      longitude: weightedLon / totalWeight,
      altitude: weightedAlt / totalWeight
    };
  }

  /**
   * Calculate confidence based on intersection spread and sight line quality
   */
  calculateConfidence(intersections, sightLines) {
    if (intersections.length === 0) return 0;

    // Base confidence from sight line quality
    const avgSightLineConfidence = sightLines.reduce((sum, sight) => 
      sum + sight.analysis.confidence, 0) / sightLines.length;

    // Calculate spread of intersections
    const lats = intersections.map(i => i.latitude);
    const lons = intersections.map(i => i.longitude);
    
    const latSpread = Math.max(...lats) - Math.min(...lats);
    const lonSpread = Math.max(...lons) - Math.min(...lons);
    
    // Convert to meters (rough approximation)
    const latSpreadMeters = latSpread * 111000; // 1 degree ≈ 111km
    const lonSpreadMeters = lonSpread * 111000 * Math.cos(this.toRadians(lats[0]));
    const totalSpread = Math.sqrt(latSpreadMeters * latSpreadMeters + lonSpreadMeters * lonSpreadMeters);

    // Confidence decreases with spread
    const spreadConfidence = Math.max(0, 100 - (totalSpread / 10)); // 10m spread = 10% confidence reduction

    // Combine factors
    const finalConfidence = (avgSightLineConfidence * 0.7) + (spreadConfidence * 0.3);
    
    return Math.min(100, Math.max(0, finalConfidence));
  }

  /**
   * Calculate accuracy estimate in meters
   */
  calculateAccuracy(intersections) {
    if (intersections.length < 2) return null;

    const lats = intersections.map(i => i.latitude);
    const lons = intersections.map(i => i.longitude);
    
    const latSpread = Math.max(...lats) - Math.min(...lats);
    const lonSpread = Math.max(...lons) - Math.min(...lons);
    
    // Convert to meters
    const latSpreadMeters = latSpread * 111000;
    const lonSpreadMeters = lonSpread * 111000 * Math.cos(this.toRadians(lats[0]));
    
    return Math.sqrt(latSpreadMeters * latSpreadMeters + lonSpreadMeters * lonSpreadMeters);
  }

  /**
   * Calculate distance between two points in meters
   */
  calculateDistance(point1, point2) {
    const R = 6371000; // Earth's radius in meters
    const lat1 = this.toRadians(point1.latitude);
    const lat2 = this.toRadians(point2.latitude);
    const deltaLat = this.toRadians(point2.latitude - point1.latitude);
    const deltaLon = this.toRadians(point2.longitude - point1.longitude);

    const a = Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
              Math.cos(lat1) * Math.cos(lat2) *
              Math.sin(deltaLon / 2) * Math.sin(deltaLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
  }

  toRadians(degrees) {
    return degrees * (Math.PI / 180);
  }

  toDegrees(radians) {
    return radians * (180 / Math.PI);
  }
}
