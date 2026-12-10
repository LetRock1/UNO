import 'dotenv/config';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  try {
    const app = await NestFactory.create(AppModule);
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    app.enableCors({
      origin: process.env.CORS_ORIGIN,
      credentials: true,
    });

    const port = Number(process.env.PORT);
    await app.listen(port);
    logger.log(`UNO backend listening on port ${port}`);
  } catch (err: unknown) {
    logger.error('Failed to start backend', err instanceof Error ? err.stack : String(err));
    process.exit(1);
  }
}

void bootstrap();
