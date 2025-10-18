import express from 'express';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { SessionService } from '../services/sessionService.js';
import { GeminiService } from '../services/geminiService.js';
import { TriangulationService } from '../services/triangulationService.js';

const router = express.Router();
const sessionService = new SessionService();
const geminiService = new GeminiService();
const triangulationService = new TriangulationService();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  }
});

// Create new session
router.post('/create', async (req, res) => {
  try {
    const { targetPerson, description } = req.body;
    
    if (!targetPerson) {
      return res.status(400).json({
        success: false,
        error: 'Target person is required'
      });
    }

    const sessionId = uuidv4();
    const session = await sessionService.createSession(sessionId, {
      targetPerson,
      description: description || '',
      createdAt: new Date(),
      sightLines: [],
      voiceNotes: [],
      chatHistory: []
    });

    res.json({
      success: true,
      sessionId,
      session
    });
  } catch (error) {
    console.error('Error creating session:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create session',
      message: error.message
    });
  }
});

// Submit camera sight line
router.post('/:id/sight-line', upload.single('image'), async (req, res) => {
  try {
    const { id } = req.params;
    const { latitude, longitude, altitude, heading, timestamp } = req.body;
    const imageFile = req.file;

    if (!imageFile) {
      return res.status(400).json({
        success: false,
        error: 'Image file is required'
      });
    }

    if (!latitude || !longitude || !heading) {
      return res.status(400).json({
        success: false,
        error: 'GPS coordinates and heading are required'
      });
    }

    // Get session
    const session = await sessionService.getSession(id);
    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'Session not found'
      });
    }

    // Analyze image with Gemini Vision
    const imageAnalysis = await geminiService.analyzeImage(imageFile.path, {
      targetPerson: session.targetPerson,
      description: session.description
    });

    // Create sight line data
    const sightLine = {
      id: uuidv4(),
      timestamp: timestamp || new Date().toISOString(),
      location: {
        latitude: parseFloat(latitude),
        longitude: parseFloat(longitude),
        altitude: parseFloat(altitude) || 0,
        heading: parseFloat(heading)
      },
      imagePath: imageFile.path,
      analysis: imageAnalysis,
      confidence: imageAnalysis.confidence || 0
    };

    // Add to session
    await sessionService.addSightLine(id, sightLine);

    // Perform triangulation if we have multiple sight lines
    let triangulationResult = null;
    if (session.sightLines.length >= 2) {
      triangulationResult = await triangulationService.calculatePosition([
        ...session.sightLines,
        sightLine
      ]);
    }

    res.json({
      success: true,
      sightLine,
      triangulationResult,
      message: 'Sight line added successfully'
    });
  } catch (error) {
    console.error('Error adding sight line:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to add sight line',
      message: error.message
    });
  }
});

// Submit voice note
router.post('/:id/voice', upload.single('audio'), async (req, res) => {
  try {
    const { id } = req.params;
    const { latitude, longitude, timestamp } = req.body;
    const audioFile = req.file;

    if (!audioFile) {
      return res.status(400).json({
        success: false,
        error: 'Audio file is required'
      });
    }

    // Get session
    const session = await sessionService.getSession(id);
    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'Session not found'
      });
    }

    // Transcribe and analyze audio with Gemini
    const audioAnalysis = await geminiService.analyzeAudio(audioFile.path, {
      targetPerson: session.targetPerson,
      description: session.description
    });

    // Create voice note data
    const voiceNote = {
      id: uuidv4(),
      timestamp: timestamp || new Date().toISOString(),
      location: {
        latitude: parseFloat(latitude) || null,
        longitude: parseFloat(longitude) || null
      },
      audioPath: audioFile.path,
      transcription: audioAnalysis.transcription,
      analysis: audioAnalysis,
      confidence: audioAnalysis.confidence || 0
    };

    // Add to session
    await sessionService.addVoiceNote(id, voiceNote);

    res.json({
      success: true,
      voiceNote,
      message: 'Voice note added successfully'
    });
  } catch (error) {
    console.error('Error adding voice note:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to add voice note',
      message: error.message
    });
  }
});

// Chat with AI
router.post('/:id/chat', async (req, res) => {
  try {
    const { id } = req.params;
    const { message } = req.body;

    if (!message) {
      return res.status(400).json({
        success: false,
        error: 'Message is required'
      });
    }

    // Get session
    const session = await sessionService.getSession(id);
    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'Session not found'
      });
    }

    // Generate AI response
    const aiResponse = await geminiService.chatWithContext(message, {
      session,
      targetPerson: session.targetPerson,
      description: session.description,
      sightLines: session.sightLines,
      voiceNotes: session.voiceNotes,
      chatHistory: session.chatHistory
    });

    // Add to chat history
    const chatEntry = {
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      userMessage: message,
      aiResponse: aiResponse.response,
      suggestions: aiResponse.suggestions || []
    };

    await sessionService.addChatEntry(id, chatEntry);

    res.json({
      success: true,
      chatEntry,
      message: 'Chat response generated successfully'
    });
  } catch (error) {
    console.error('Error processing chat:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process chat',
      message: error.message
    });
  }
});

// Get session data
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const session = await sessionService.getSession(id);
    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'Session not found'
      });
    }

    // Perform triangulation if we have enough data
    let triangulationResult = null;
    if (session.sightLines.length >= 2) {
      triangulationResult = await triangulationService.calculatePosition(session.sightLines);
    }

    res.json({
      success: true,
      session: {
        ...session,
        triangulationResult
      }
    });
  } catch (error) {
    console.error('Error getting session:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get session',
      message: error.message
    });
  }
});

export default router;
