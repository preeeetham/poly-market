/**
 * Main server entry point for PolyMarket backend
 */

import express from 'express';
import cors from 'cors';
import { initDatabase } from './db/database.js';
import { config } from './config.js';
import marketRoutes from './routes/markets.js';
import walletRoutes from './routes/wallets.js';
import transactionRoutes from './routes/transactions.js';
import { rateLimit } from './middleware/rateLimit.js';

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/api', rateLimit);

// Request logging
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    environment: config.server.nodeEnv,
  });
});

// API routes
app.use('/api/markets', marketRoutes);
app.use('/api/wallets', walletRoutes);
app.use('/api/transactions', transactionRoutes);

// Error handling middleware
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Error:', err);
  res.status(500).json({
    error: 'Internal server error',
    message: config.server.nodeEnv === 'development' ? err.message : undefined,
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Initialize database
initDatabase();

// Start server
const port = config.server.port;
app.listen(port, () => {
  console.log(`
╔════════════════════════════════════════╗
║   PolyMarket Backend API Server       ║
║   Listening on port ${port}                  ║
║   Environment: ${config.server.nodeEnv.padEnd(20)}║
╚════════════════════════════════════════╝
  `);
  console.log(`Health check: http://localhost:${port}/health`);
  console.log(`API base: http://localhost:${port}/api`);
});

