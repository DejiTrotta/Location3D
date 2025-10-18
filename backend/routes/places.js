import express from 'express';
import { GoogleMapsService } from '../services/googleMapsService.js';

const router = express.Router();
const googleMapsService = new GoogleMapsService();

// Get nearby places
router.post('/nearby', async (req, res) => {
  try {
    const { latitude, longitude, radius = 1000, type = 'establishment' } = req.body;

    if (!latitude || !longitude) {
      return res.status(400).json({
        success: false,
        error: 'Latitude and longitude are required'
      });
    }

    const places = await googleMapsService.getNearbyPlaces({
      latitude: parseFloat(latitude),
      longitude: parseFloat(longitude),
      radius: parseInt(radius),
      type
    });

    res.json({
      success: true,
      places,
      count: places.length
    });
  } catch (error) {
    console.error('Error getting nearby places:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get nearby places',
      message: error.message
    });
  }
});

// Get place details
router.get('/details/:placeId', async (req, res) => {
  try {
    const { placeId } = req.params;

    if (!placeId) {
      return res.status(400).json({
        success: false,
        error: 'Place ID is required'
      });
    }

    const placeDetails = await googleMapsService.getPlaceDetails(placeId);

    res.json({
      success: true,
      place: placeDetails
    });
  } catch (error) {
    console.error('Error getting place details:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get place details',
      message: error.message
    });
  }
});

// Geocode address
router.post('/geocode', async (req, res) => {
  try {
    const { address } = req.body;

    if (!address) {
      return res.status(400).json({
        success: false,
        error: 'Address is required'
      });
    }

    const geocodeResult = await googleMapsService.geocodeAddress(address);

    res.json({
      success: true,
      geocode: geocodeResult
    });
  } catch (error) {
    console.error('Error geocoding address:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to geocode address',
      message: error.message
    });
  }
});

// Reverse geocode coordinates
router.post('/reverse-geocode', async (req, res) => {
  try {
    const { latitude, longitude } = req.body;

    if (!latitude || !longitude) {
      return res.status(400).json({
        success: false,
        error: 'Latitude and longitude are required'
      });
    }

    const reverseGeocodeResult = await googleMapsService.reverseGeocode({
      latitude: parseFloat(latitude),
      longitude: parseFloat(longitude)
    });

    res.json({
      success: true,
      address: reverseGeocodeResult
    });
  } catch (error) {
    console.error('Error reverse geocoding:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to reverse geocode',
      message: error.message
    });
  }
});

export default router;
