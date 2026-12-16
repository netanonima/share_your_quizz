import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import * as bodyParser from 'body-parser';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

async function bootstrap() {
  /*
  const httpsOptions = {
    key: fs.readFileSync('/folder/your.key'),
    cert: fs.readFileSync('/folder/your.crt'),
  };
  */
  const app = await NestFactory.create(AppModule);
  app.use(bodyParser.json({ limit: '50mb' }));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  const configService = new ConfigService();

  app.enableCors({
    allowedHeaders: '*',
    origin: (origin, callback) => {
      const allowedOrigin = configService.get('FRONTEND_URL');
      callback(null, !allowedOrigin || origin === allowedOrigin);
    },
    credentials: true,
  });
  await app.listen(configService.get('BACKEND_PORT'));
}
bootstrap();
