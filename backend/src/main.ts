import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import * as bodyParser from 'body-parser';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';

// Games live in memory: a crash ends every running game. Log stray
// promise rejections instead of letting them kill the process.
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});

async function bootstrap() {
  /*
  const httpsOptions = {
    key: fs.readFileSync('/folder/your.key'),
    cert: fs.readFileSync('/folder/your.crt'),
  };
  */
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.use(bodyParser.json({ limit: '50mb' }));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  const configService = new ConfigService();

  // Behind a reverse proxy, take the client IP from X-Forwarded-For
  // (needed for rate limiting). Value: number of proxies in front.
  const trustProxy = Number(configService.get('TRUST_PROXY', 0));
  if (trustProxy > 0) {
    app.set('trust proxy', trustProxy);
  }

  const allowedOrigin = configService.get('FRONTEND_URL');
  if (!allowedOrigin) {
    console.warn('FRONTEND_URL is not set: CORS accepts every origin.');
  }
  app.enableCors({
    origin: (origin, callback) => {
      callback(null, !allowedOrigin || origin === allowedOrigin);
    },
  });
  await app.listen(configService.get('BACKEND_PORT'));
}
bootstrap();
