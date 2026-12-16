import { Module } from '@nestjs/common';
import { MediasService } from './medias.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Media } from 'medias/entities/media.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Media])],
  providers: [MediasService],
  exports: [MediasService, TypeOrmModule],
})
export class MediasModule {}
