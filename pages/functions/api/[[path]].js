// Every /api/* request (creating a room, a room's WebSocket) goes to the game Worker.
// Pages only runs this for /api/*; the website files are served directly.
export const onRequest = ({ request, env }) => env.GAME.fetch(request);
