import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateQuestionDto } from './dto/create-question.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';
import { Question } from 'questions/entities/question.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Quizz } from 'quizzs/entities/quizz.entity';
import { User } from 'users/entities/user.entity';
import { Choice } from 'choices/entities/choice.entity';
import { Media } from 'medias/entities/media.entity';
import { MediasService } from 'medias/medias.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class QuestionsService {
  constructor(
    @InjectRepository(Question)
    private readonly questionRepository: Repository<Question>,
    @InjectRepository(Quizz)
    private readonly quizzRepository: Repository<Quizz>,
    private readonly mediaService: MediasService,
    @InjectRepository(Media)
    private readonly mediaRepository: Repository<Media>,
    private config: ConfigService,
  ) {}

  async create(quizzId, createQuestionDto: CreateQuestionDto, user: User) {
    const quizz = await this.quizzRepository.findOne({
      where: {
        id: quizzId,
        user: { id: user.id },
      },
    });
    if (!quizz) {
      throw new NotFoundException('Quizz not found');
    }
    const question = new Question();
    question.question = createQuestionDto.question;
    question.quizz = quizz;
    return await this.questionRepository.save(question);
  }

  async findAllByQuizz(quizzId, user: User): Promise<Question[]> {
    const quizz = await this.quizzRepository.findOne({
      where: {
        id: quizzId,
        user: { id: user.id },
      },
    });
    if (!quizz) {
      throw new NotFoundException('Quizz not found');
    }

    // The choices come along, so the editor shows a whole quizz in one request.
    const question = await this.questionRepository.find({
      where: {
        quizz: { id: quizz.id },
      },
      relations: ['media', 'choices'],
      order: { id: 'ASC', choices: { id: 'ASC' } },
    });
    if (!question) {
      throw new NotFoundException('Question not found');
    }

    return question;
  }

  async update(id: number, updateQuestionDto: UpdateQuestionDto, user: User) {
    const question = await this.questionRepository.findOne({
      where: {
        id: id,
      },
      relations: ['quizz', 'quizz.user', 'media'],
    });
    if (!question) {
      throw new NotFoundException('Question not found');
    }
    if (question.quizz.user.id !== user.id) {
      throw new ForbiddenException('You do not have permission');
    }
    question.question = updateQuestionDto.question;
    if (updateQuestionDto.listen_first !== undefined) {
      question.listen_first = updateQuestionDto.listen_first;
    }
    if (updateQuestionDto.progressive_image !== undefined) {
      question.progressive_image = updateQuestionDto.progressive_image;
    }
    question.quizz.modified_on = new Date();

    if (updateQuestionDto.media && updateQuestionDto.mediaName) {
      const oldMedia = question.media;

      const media = new Media();
      const mediaMatch = updateQuestionDto.media.match(
        /^data:(image|audio|video)\/([\w.+-]+);base64,/,
      );
      if (!mediaMatch) {
        throw new BadRequestException('Unsupported media type');
      }
      const type = mediaMatch[1];
      const subtype = mediaMatch[2].toLowerCase();
      const isImage = type === 'image';
      const isAudio = type === 'audio' || subtype === 'ogg';
      const isVideo = type === 'video' && subtype !== 'ogg';

      let filename = this.sanitizeBaseName(updateQuestionDto.mediaName);
      const oldExtension = this.sanitizeExtension(
        updateQuestionDto.mediaName,
        subtype,
      );
      let duration = '';
      let newExtension = '';
      if (isImage) newExtension = 'png';
      if (isAudio) newExtension = 'mp3';
      if (isVideo) newExtension = 'mp4';
      const newMediaName = filename + '.' + newExtension;
      const filePath =
        this.config.get('MEDIA_PATH') +
        '/quizzesMedias/' +
        question.quizz.id +
        '/questions/' +
        question.id +
        '/';
      let size = 0;
      let thisExtension = '';
      if (isImage) {
        const newBuffer = await this.mediaService.convertAndResizeImage(
          updateQuestionDto.media,
        );
        await this.mediaService.writeBufferToFile(
          newBuffer,
          filePath,
          newMediaName,
        );
        size = Math.round((newBuffer.length / 1024 / 1024) * 100) / 100;
        thisExtension = newExtension;
      }
      if (isAudio || isVideo) {
        const currentFilePath = filePath + filename + '.' + oldExtension;
        duration = await this.mediaService.saveFile(
          updateQuestionDto.media,
          currentFilePath,
        );
        size =
          Math.round((updateQuestionDto.media.length / 1024 / 1024) * 100) /
          100;
        filename = filename + '1';
        const newFilePath = filePath + filename + '.' + newExtension;
        await this.mediaService.convertFile(currentFilePath, newFilePath);
        thisExtension = newExtension;
      }
      media.file_path = filePath;
      media.filename = filename;
      media.size = size;
      media.type = type;
      media.extension = thisExtension;
      media.duration = duration;
      question.media = await this.mediaRepository.save(media);
      await this.questionRepository.save(question);

      if (oldMedia) {
        const oldPath = this.fullPath(oldMedia);
        const newPath = this.fullPath(media);
        await this.mediaRepository.remove(oldMedia);
        if (oldPath !== newPath) {
          await this.safeEraseFile(oldMedia);
        }
      }
    }
    return await this.questionRepository.save(question);
  }

  // Keeps only a safe base name: no folders, no extension, no special chars.
  private sanitizeBaseName(name: string): string {
    const base = name.split(/[\\/]/).pop() ?? '';
    const dot = base.lastIndexOf('.');
    const withoutExtension = dot > 0 ? base.slice(0, dot) : base;
    const clean = withoutExtension
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 50);
    return clean || 'media';
  }

  private sanitizeExtension(name: string, fallback: string): string {
    const dot = name.lastIndexOf('.');
    const extension = dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
    if (/^[a-z0-9]{1,5}$/.test(extension)) return extension;
    const cleanFallback = fallback.replace(/[^a-z0-9]/g, '').slice(0, 5);
    return cleanFallback || 'tmp';
  }

  private fullPath(media: Media): string {
    return `${media.file_path}${media.filename}.${media.extension}`;
  }

  private async safeEraseFile(media: Media): Promise<void> {
    try {
      await this.mediaService.eraseFile(
        media.file_path,
        media.filename,
        media.extension,
      );
    } catch (err) {
      console.error(`Media file not deleted (${this.fullPath(media)}):`, err);
    }
  }

  async remove(id: number, user: User) {
    const question = await this.questionRepository.findOne({
      where: {
        id: id,
      },
      relations: ['quizz', 'quizz.user', 'media'],
    });
    if (!question) {
      throw new NotFoundException('Question not found');
    }
    if (question.quizz.user.id !== user.id) {
      throw new ForbiddenException('You do not have permission');
    }

    question.quizz.modified_on = new Date();
    await this.quizzRepository.save(question.quizz);

    const media = question.media;

    // The choices first: their foreign key does not cascade.
    await this.questionRepository.manager.transaction(async (manager) => {
      await manager.delete(Choice, { question: { id: question.id } });
      await manager.remove(question);
    });

    if (media) {
      await this.mediaRepository.remove(media);
      await this.safeEraseFile(media);
    }
  }

  async removeMedia(id: number, user: User) {
    const media = await this.mediaRepository.findOne({
      where: {
        id: id,
      },
      relations: ['question', 'question.quizz', 'question.quizz.user'],
    });
    if (!media) {
      throw new NotFoundException('Media not found');
    }
    if (media.question.quizz.user.id !== user.id) {
      throw new ForbiddenException('You do not have permission');
    }

    const question = await this.questionRepository.findOne({
      where: {
        media: { id: media.id },
      },
      relations: ['quizz', 'quizz.user', 'media'],
    });
    if (!question) {
      throw new NotFoundException('Question not found');
    }
    if (question.quizz.user.id !== user.id) {
      throw new ForbiddenException('You do not have permission');
    }
    question.media = null;
    await this.questionRepository.save(question);
    await this.mediaRepository.remove(media);
    await this.safeEraseFile(media);
  }
}
