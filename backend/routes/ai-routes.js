const express = require('express');
const aiRouter = express.Router();
const { magicTailor, optimizeBullet, organizeSkills, quickResume } = require('../controllers/ai-controller');
const { route } = require('../utils/pythonAI');
const { protect } = require('../middlewares/authmiddleware');
const { aiUsageMiddleware } = require('../middlewares/aiUsageMiddleware');

aiRouter.post('/quick-resume', protect, aiUsageMiddleware, quickResume);
aiRouter.post('/tailor-resume', protect, aiUsageMiddleware, route('tailor', magicTailor));
aiRouter.post('/magic-tailor', protect, aiUsageMiddleware, route('tailor', magicTailor));
aiRouter.post('/optimize-bullet', protect, aiUsageMiddleware, route('bullet', optimizeBullet));
aiRouter.post('/organize-skills', protect, aiUsageMiddleware, route('skills', organizeSkills));

module.exports = aiRouter;
