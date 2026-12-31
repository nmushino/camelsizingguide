const path = require('path');
const express = require('express');

const app = express();
const port = process.env.PORT || 8080;

// Only public/ and the PatternFly assets are served, never the repository root.
app.use(express.static(path.join(__dirname, 'public')));
app.use('/vendor/patternfly', express.static(path.join(__dirname, 'node_modules/patternfly/dist')));

app.listen(port, () => console.log('server on ' + port));
