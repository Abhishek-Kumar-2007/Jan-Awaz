const express = require('express');
const aiService = require('../services/aiService');
const { verifyToken } = require('../utils/security');

function createAiRouter(db) {
  const router = express.Router();

  router.post('/assistant', (req, res) => {
    let userId = null;
    const header = req.headers.authorization || '';
    if (header.startsWith('Bearer ')) {
      try {
        const decoded = verifyToken(header.slice(7).trim());
        if (decoded.role === 'user') userId = decoded.id;
      } catch {
        // optional auth
      }
    }

    const result = aiService.runAssistant({
      message: req.body.message,
      language: req.body.language || 'en',
      db,
      userId,
    });
    res.json(result);
  });

  router.post('/classify', (req, res) => {
    const result = aiService.classifyComplaint({
      description: req.body.description || '',
      originalLanguage: req.body.language || 'en',
      photoName: req.body.photoName || '',
    });
    res.json(result);
  });

  router.post('/translate', (req, res) => {
    const translatedText = aiService.translateToEnglish(
      req.body.text || '',
      req.body.sourceLanguage || 'en'
    );
    res.json({ translatedText });
  });

  return router;
}

module.exports = createAiRouter;
