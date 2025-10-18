# Location3D Backend API

A multimodal backend server for the Location3D application with voice, camera, and chat capabilities integrated with Google Maps and Gemini AI.

## 🚀 Features

### **1. Camera/Vision** 📷
- Submit photos with GPS + compass heading
- Gemini Vision analyzes images to verify target person
- Extracts relative position, distance, crowd density

### **2. Voice** 🎤
- Submit voice notes with location clues
- Gemini transcribes and extracts location hints
- E.g., "They're near the stage by the red tent"

### **3. Chat** 💬
- Chat with AI about finding the person
- Get suggestions on where to look
- AI considers all sight lines and gives directions

### **4. Google Maps Integration** 🗺️
- Calculates precise GPS coordinates using triangulation
- Fetches nearby landmarks automatically
- Returns places near estimated position

### **5. Advanced Triangulation**
- Uses bearing/heading from multiple cameras
- Calculates line intersections in 3D space
- Confidence scoring based on geometry and count

## 📡 API Endpoints

```
POST   /api/session/create              - Create session
POST   /api/session/:id/sight-line      - Submit camera image
POST   /api/session/:id/voice           - Submit voice note
POST   /api/session/:id/chat            - Chat with AI
GET    /api/session/:id                 - Get all data
POST   /api/places/nearby               - Get nearby places
GET    /api/places/details/:placeId     - Get place details
POST   /api/places/geocode              - Geocode address
POST   /api/places/reverse-geocode      - Reverse geocode coordinates
GET    /api/health                      - Health check
```

## 🛠️ Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Environment Variables
Create a `.env` file with:
```env
# API Keys
GEMINI_API_KEY=your_gemini_api_key_here
GOOGLE_MAPS_API_KEY=your_google_maps_api_key_here

# Server Configuration
PORT=3001
NODE_ENV=development
FRONTEND_URL=http://localhost:3000
```

### 3. Get API Keys
- **Gemini API**: https://aistudio.google.com/app/apikey
- **Google Maps API**: https://console.cloud.google.com/
  - Enable: Places API, Geocoding API, Maps JavaScript API

### 4. Run the Server
```bash
# Development
npm run dev

# Production
npm start
```

## 📊 Example Usage

### Create Session
```bash
curl -X POST http://localhost:3001/api/session/create \
  -H "Content-Type: application/json" \
  -d '{
    "targetPerson": "John Smith",
    "description": "Wearing red shirt, blue jeans"
  }'
```

### Submit Camera Sight Line
```bash
curl -X POST http://localhost:3001/api/session/{sessionId}/sight-line \
  -F "image=@photo.jpg" \
  -F "latitude=40.7128" \
  -F "longitude=-74.0060" \
  -F "heading=45" \
  -F "altitude=10"
```

### Chat with AI
```bash
curl -X POST http://localhost:3001/api/session/{sessionId}/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Where should I look next?"
  }'
```

## 🏗️ Architecture

- **Express.js** - Web framework
- **Multer** - File upload handling
- **Google Generative AI** - Gemini integration
- **Google Maps API** - Location services
- **In-memory storage** - Session management (use Redis/DB in production)

## 🔧 Development

The server runs on port 3001 by default and includes:
- CORS enabled for frontend integration
- Rate limiting for API protection
- File upload support for images/audio
- Comprehensive error handling
- Health check endpoints

## 🚀 Production Deployment

For production deployment:
1. Use Redis or database for session storage
2. Implement proper authentication
3. Add request validation middleware
4. Set up monitoring and logging
5. Configure proper CORS origins
6. Use environment-specific configurations
