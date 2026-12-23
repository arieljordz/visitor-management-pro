// docs/index.ts
import { Router } from "express";
import swaggerUi from "swagger-ui-express";
import { buildOpenApiDocument } from "./openapi";

/** /api/docs (interactive page) and /api/docs/openapi.json. Mounted by app.ts outside production only. */
export const createDocsRouter = () => {
  const document = buildOpenApiDocument();
  const router = Router();
  router.get("/openapi.json", (_req, res) => {
    res.json(document);
  });
  router.use("/", swaggerUi.serve, swaggerUi.setup(document, { customSiteTitle: "Visitor Management Pro API" }));
  return router;
};
