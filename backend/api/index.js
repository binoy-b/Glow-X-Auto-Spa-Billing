const app = require('../server');
const { connect } = require('../db');

let connectionPromise;

module.exports = async (req, res) => {
  if (!connectionPromise) {
    connectionPromise = connect().catch((error) => {
      connectionPromise = undefined;
      throw error;
    });
  }

  try {
    await connectionPromise;
    return app(req, res);
  } catch (error) {
    console.error('Database connection failed:', error.message);
    return res.status(503).json({ error: error.message });
  }
};
