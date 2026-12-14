const express = require('express');
const cors = require('cors');
const { CORS_ORIGIN, trustProxy } = require('./config/env');
const routes = require('./routes');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const { originProtection } = require('./middleware/csrf');

const app = express();

// Prisma raw queries return MySQL BIGINT / INT UNSIGNED values as JavaScript BigInt, and
// JSON.stringify cannot serialise them. Converting them to numbers keeps every endpoint
// serialisable and prevents a response from crashing the process (financial ids and
// counts are far below Number.MAX_SAFE_INTEGER).
// eslint-disable-next-line no-extend-native
BigInt.prototype.toJSON = function toJSON() {
  return Number(this);
};

if (trustProxy) {
  app.set('trust proxy', trustProxy);
}

app.disable('x-powered-by');
app.use(cors({ origin: CORS_ORIGIN, credentials: true }));
app.use(originProtection);
app.use(express.json({ limit: '1mb' }));

app.get('/', (req, res) => {
  res.json({ name: 'Mystery Shopper API', version: '1.0.0', docs: '/api/health' });
});

app.use('/api', routes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
