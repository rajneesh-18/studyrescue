import { createServer } from "../server/server.js";

const port = Number(process.argv[2]) || Number(process.env.PORT) || 4173;
createServer().listen(port, "127.0.0.1", function () {
  process.stdout.write("StudyRescue on http://127.0.0.1:" + port + "\n");
});
