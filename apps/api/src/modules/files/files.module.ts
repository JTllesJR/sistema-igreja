import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module.js';
import { PrismaService } from '../../platform/database/prisma.service.js';
import { FILE_STORAGE } from './files.tokens.js';
import { PrismaFileStorage } from './infrastructure/prisma-file-storage.js';

/** Dono da tabela `stored_file` (ADR 0001, ADR 0029): os outros módulos só usam a porta `FileStorage`, exportada aqui. */
@Module({
  imports: [DatabaseModule],
  providers: [
    {
      provide: FILE_STORAGE,
      useFactory: (prisma: PrismaService) => new PrismaFileStorage(prisma),
      inject: [PrismaService],
    },
  ],
  exports: [FILE_STORAGE],
})
export class FilesModule {}
