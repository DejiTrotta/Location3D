import axios from 'axios';

export class GoogleMapsService {
  constructor() {
    this.apiKey = process.env.GOOGLE_MAPS_API_KEY;
    if (!this.apiKey) {
      console.warn('GOOGLE_MAPS_API_KEY environment variable is not set');
      return;
    }
    
    this.baseUrl = 'https://maps.googleapis.com/maps/api';
  }

  async getNearbyPlaces({ latitude, longitude, radius = 1000, type = 'establishment' }) {
    try {
      const url = `${this.baseUrl}/place/nearbysearch/json`;
      const params = {
        location: `${latitude},${longitude}`,
        radius: radius,
        type: type,
        key: this.apiKey
      };

      const response = await axios.get(url, { params });
      
      if (response.data.status !== 'OK') {
        throw new Error(`Google Places API error: ${response.data.status}`);
      }

      return response.data.results.map(place => ({
        placeId: place.place_id,
        name: place.name,
        vicinity: place.vicinity,
        rating: place.rating,
        priceLevel: place.price_level,
        types: place.types,
        location: {
          latitude: place.geometry.location.lat,
          longitude: place.geometry.location.lng
        },
        photos: place.photos ? place.photos.map(photo => ({
          photoReference: photo.photo_reference,
          height: photo.height,
          width: photo.width
        })) : []
      }));
    } catch (error) {
      console.error('Error getting nearby places:', error);
      throw new Error(`Failed to get nearby places: ${error.message}`);
    }
  }

  async getPlaceDetails(placeId) {
    try {
      const url = `${this.baseUrl}/place/details/json`;
      const params = {
        place_id: placeId,
        fields: 'name,formatted_address,geometry,formatted_phone_number,website,rating,reviews,photos,opening_hours',
        key: this.apiKey
      };

      const response = await axios.get(url, { params });
      
      if (response.data.status !== 'OK') {
        throw new Error(`Google Places API error: ${response.data.status}`);
      }

      const place = response.data.result;
      return {
        placeId: place.place_id,
        name: place.name,
        address: place.formatted_address,
        phone: place.formatted_phone_number,
        website: place.website,
        rating: place.rating,
        reviews: place.reviews ? place.reviews.map(review => ({
          author: review.author_name,
          rating: review.rating,
          text: review.text,
          time: review.time
        })) : [],
        location: {
          latitude: place.geometry.location.lat,
          longitude: place.geometry.location.lng
        },
        photos: place.photos ? place.photos.map(photo => ({
          photoReference: photo.photo_reference,
          height: photo.height,
          width: photo.width
        })) : [],
        openingHours: place.opening_hours ? {
          openNow: place.opening_hours.open_now,
          periods: place.opening_hours.periods
        } : null
      };
    } catch (error) {
      console.error('Error getting place details:', error);
      throw new Error(`Failed to get place details: ${error.message}`);
    }
  }

  async geocodeAddress(address) {
    try {
      const url = `${this.baseUrl}/geocode/json`;
      const params = {
        address: address,
        key: this.apiKey
      };

      const response = await axios.get(url, { params });
      
      if (response.data.status !== 'OK') {
        throw new Error(`Google Geocoding API error: ${response.data.status}`);
      }

      return response.data.results.map(result => ({
        address: result.formatted_address,
        location: {
          latitude: result.geometry.location.lat,
          longitude: result.geometry.location.lng
        },
        placeId: result.place_id,
        types: result.types,
        addressComponents: result.address_components
      }));
    } catch (error) {
      console.error('Error geocoding address:', error);
      throw new Error(`Failed to geocode address: ${error.message}`);
    }
  }

  async reverseGeocode({ latitude, longitude }) {
    try {
      const url = `${this.baseUrl}/geocode/json`;
      const params = {
        latlng: `${latitude},${longitude}`,
        key: this.apiKey
      };

      const response = await axios.get(url, { params });
      
      if (response.data.status !== 'OK') {
        throw new Error(`Google Geocoding API error: ${response.data.status}`);
      }

      return response.data.results.map(result => ({
        address: result.formatted_address,
        placeId: result.place_id,
        types: result.types,
        addressComponents: result.address_components
      }));
    } catch (error) {
      console.error('Error reverse geocoding:', error);
      throw new Error(`Failed to reverse geocode: ${error.message}`);
    }
  }

  async getDirections(origin, destination, waypoints = []) {
    try {
      const url = `${this.baseUrl}/directions/json`;
      const params = {
        origin: origin,
        destination: destination,
        waypoints: waypoints.join('|'),
        key: this.apiKey
      };

      const response = await axios.get(url, { params });
      
      if (response.data.status !== 'OK') {
        throw new Error(`Google Directions API error: ${response.data.status}`);
      }

      return response.data.routes.map(route => ({
        summary: route.summary,
        legs: route.legs.map(leg => ({
          distance: leg.distance,
          duration: leg.duration,
          startAddress: leg.start_address,
          endAddress: leg.end_address,
          steps: leg.steps.map(step => ({
            instruction: step.html_instructions,
            distance: step.distance,
            duration: step.duration,
            startLocation: {
              latitude: step.start_location.lat,
              longitude: step.start_location.lng
            },
            endLocation: {
              latitude: step.end_location.lat,
              longitude: step.end_location.lng
            }
          }))
        })),
        overviewPolyline: route.overview_polyline
      }));
    } catch (error) {
      console.error('Error getting directions:', error);
      throw new Error(`Failed to get directions: ${error.message}`);
    }
  }
}
