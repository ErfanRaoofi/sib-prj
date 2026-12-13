import "reflect-metadata";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { config } from "dotenv";
import { json, urlencoded, static as expressStatic } from "express";
import type { NextFunction, Request, Response } from "express";
import {
  BadRequestException,
  Catch,
  HttpException,
  ValidationPipe,
  type ArgumentsHost,
  type ExceptionFilter,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
config({ path: join(root, ".env") });

if (!process.env.DATABASE_URL?.trim()) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

@Catch()
class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const message =
        typeof body === "string"
          ? body
          : Array.isArray((body as { message?: unknown }).message)
            ? ((body as { message: string[] }).message.join("، "))
            : ((body as { message?: string }).message ?? "درخواست نامعتبر است");
      response.status(status).json({ message });
      return;
    }
    response.status(500).json({ message: "خطای داخلی سرور" });
  }
}

function allowWrite(req: Request): boolean {
  const site = req.header("sec-fetch-site");
  if (site === "same-origin" || site === "none") return true;
  if (!site) {
    const origin = req.header("origin");
    return Boolean(origin && origin !== "null");
  }
  return false;
}

function webRoot(): string | null {
  const candidates = [
    join(root, "client/dist/sib/browser"),
    join(root, "client/dist/client/browser"),
  ];
  return candidates.find((path) => existsSync(join(path, "index.html"))) ?? null;
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.use(json({ limit: "2mb" }));
  app.use(urlencoded({ extended: true, limit: "2mb" }));
  app.setGlobalPrefix("api");
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      exceptionFactory: () => new BadRequestException("اطلاعات واردشده کامل یا معتبر نیست"),
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
  const server = app.getHttpAdapter().getInstance();
  server.disable("x-powered-by");
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
      next();
      return;
    }
    if (allowWrite(req)) {
      next();
      return;
    }
    res.status(403).json({ message: "درخواست رد شد" });
  });

  const client = webRoot();
  if (client) {
    app.use(expressStatic(client, { index: "index.html", fallthrough: true }));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.originalUrl.startsWith("/api")) {
        next();
        return;
      }
      if (req.method !== "GET" && req.method !== "HEAD") {
        next();
        return;
      }
      if (req.path.includes(".")) {
        res.status(404).end();
        return;
      }
      res.sendFile(join(client, "index.html"));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  await app.listen(port, "0.0.0.0");
  console.log(`sib listening on ${port}`);
}

await bootstrap();
