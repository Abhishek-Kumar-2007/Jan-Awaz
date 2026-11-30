const config = require('./config');
const { createApp } = require('./app');

const { app } = createApp();

app.listen(config.PORT, () => {
  console.log(`JanAwaz server listening on http://localhost:${config.PORT}`);
});
