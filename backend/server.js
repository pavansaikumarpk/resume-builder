// Hostinger may launch server.js directly, bypassing npm's engine checks.
// Fail before loading dependencies that require modern JavaScript runtime APIs.
if (Number(process.versions.node.split('.')[0]) !== 22) {
  console.error(`Unsupported Node.js runtime ${process.version}. Select Node.js 22.x in Hostinger deployment settings and redeploy.`);
  process.exit(1);
}

const express = require('express');
const dotenv = require('dotenv');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');

require('@babel/register')({ presets: ['@babel/preset-react'] });
dotenv.config();
const { connectDB } = require('./config/db');
const { notFound, errorHandler } = require('./middlewares/errorHandler');
const authRouter = require('./routes/authroutes');
const resumeRoutes = require('./routes/resumeroutes');
const aiRoutes = require('./routes/ai-routes');
const importRoutes = require('./routes/import-routes');
const usageRoutes = require('./routes/usage-routes');
const telemetryRoutes=require('./routes/telemetry-routes');
const feedbackRoutes=require('./routes/feedback-routes');

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = new Set([
  'https://haveresume.com',
  'https://www.haveresume.com',
  'http://localhost:5173',
  'http://localhost:4173',
  ...(process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',').map((origin) => origin.trim()).filter(Boolean) : []),
]);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error('CORS origin not allowed'));
  },
  credentials: true,
  optionsSuccessStatus: 200,
}));

app.use(helmet({
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(compression());
app.use(morgan('dev'));

const editorLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 1500, message: 'Too many editor actions, please pause for a moment.' });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: 'Too many authentication attempts, please try again later.' });
const aiLimiter = rateLimit({ windowMs: 60 * 1000, max: 10, message: 'AI rate limit exceeded. Please wait 60 seconds.' });

app.use('/api/telemetry',telemetryRoutes);
app.use('/api/feedback',feedbackRoutes);
app.use('/api/support',require('./routes/support').createRouter());
app.use('/api/auth', authLimiter, express.json({ limit: '16kb' }));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: false, limit: '16kb', parameterLimit: 30 }));
app.use(cookieParser());

app.get('/api/health', (req, res) => {
  res.set('Cache-Control','no-store');
  res.set('X-HaveResume-Release','tailoring-focused-v6');
  const databaseReady = mongoose.connection.readyState === 1;
  res.status(databaseReady ? 200 : 503).json({ status: databaseReady ? 'ok' : 'unavailable', database: databaseReady ? 'connected' : 'disconnected' });
});
app.get('/api/test', (req, res) => res.send('Resumn API is live.'));
app.use('/api/auth', authRouter);
app.use('/api/resume', editorLimiter, resumeRoutes);
app.use('/api/import', aiLimiter, importRoutes);
app.use('/api/ai', aiLimiter, aiRoutes);
app.use('/api/usage', editorLimiter, usageRoutes);

app.get('/', (req, res) => res.send('Resumn API is operating normally.'));
app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 8000;

const startServer = async () => {
  try {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      throw new Error('JWT_SECRET must be configured with at least 32 characters.');
    }
    await connectDB();
    app.listen(PORT, () => console.log(`Resumn API running on port ${PORT}`));
  } catch (error) {
    console.error('API startup failed:', error.message);
    process.exit(1);
  }
};

startServer();

