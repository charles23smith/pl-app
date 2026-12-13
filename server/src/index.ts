import "dotenv/config"; // loads server/.env into process.env before anything else runs
import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? 3000);

createApp().listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
