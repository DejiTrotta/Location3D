// In-memory session storage (in production, use Redis or database)
const sessions = new Map();

export class SessionService {
  async createSession(sessionId, sessionData) {
    const session = {
      id: sessionId,
      ...sessionData,
      sightLines: [],
      voiceNotes: [],
      chatHistory: [],
      updatedAt: new Date()
    };
    
    sessions.set(sessionId, session);
    return session;
  }

  async getSession(sessionId) {
    return sessions.get(sessionId) || null;
  }

  async updateSession(sessionId, updates) {
    const session = sessions.get(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    const updatedSession = {
      ...session,
      ...updates,
      updatedAt: new Date()
    };

    sessions.set(sessionId, updatedSession);
    return updatedSession;
  }

  async addSightLine(sessionId, sightLine) {
    const session = sessions.get(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    session.sightLines.push(sightLine);
    session.updatedAt = new Date();
    sessions.set(sessionId, session);
    return session;
  }

  async addVoiceNote(sessionId, voiceNote) {
    const session = sessions.get(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    session.voiceNotes.push(voiceNote);
    session.updatedAt = new Date();
    sessions.set(sessionId, session);
    return session;
  }

  async addChatEntry(sessionId, chatEntry) {
    const session = sessions.get(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    session.chatHistory.push(chatEntry);
    session.updatedAt = new Date();
    sessions.set(sessionId, session);
    return session;
  }

  async deleteSession(sessionId) {
    return sessions.delete(sessionId);
  }

  async getAllSessions() {
    return Array.from(sessions.values());
  }

  async getSessionsByTarget(targetPerson) {
    return Array.from(sessions.values()).filter(session => 
      session.targetPerson.toLowerCase().includes(targetPerson.toLowerCase())
    );
  }
}
