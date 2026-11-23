// Entry of preview.html: mounts the real visor app, untouched. It reads ?data= and the API base
// on its own; with `npm run dev:local` it gets this app's VITE_API_BASE, so the preview hits the
// same back the editor saves to.
import '../../visor/src/main.jsx';
