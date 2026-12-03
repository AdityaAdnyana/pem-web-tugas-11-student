import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateStudentDto } from './dto/create-student.dto.js';
import { UpdateStudentDto } from './dto/update-student.dto.js';

@Injectable()
export class StudentsService {
  constructor(private readonly prisma: PrismaService) { }

  private handlePrismaError(
    error: unknown,
    context: { id?: string; email?: string },
  ): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025' && context.id) {
        throw new NotFoundException(`Mahasiswa ${context.id} tidak ditemukan`);
      }
      if (error.code === 'P2002') {
        throw new ConflictException(
          `Email ${context.email ?? ''} sudah terdaftar`.trim(),
        );
      }
    }
    throw error;
  }

  async create(dto: CreateStudentDto, ownerId: string) {
    try {
      return await this.prisma.student.create({
        data: {
          name: dto.name.trim(),
          email: dto.email.trim().toLowerCase(),
          major: dto.major.trim(),
          ownerId,
        },
      });
    } catch (error) {
      this.handlePrismaError(error, { email: dto.email });
    }
  }

  findAll(major?: string) {
    const normalizedMajor = major?.trim();
    return this.prisma.student.findMany({
      where: normalizedMajor
        ? { major: { contains: normalizedMajor, mode: 'insensitive' } }
        : undefined,
    });
  }

  async getStats() {
    const [total, byMajor] = await Promise.all([
      this.prisma.student.count(),
      this.prisma.student.groupBy({
        by: ['major'],
        _count: { _all: true },
      }),
    ]);

    return {
      total,
      byMajor: byMajor.map((item) => ({
        major: item.major,
        count: item._count._all,
      })),
    };
  }

  async findOne(id: string, user: { id: string; role: Role }) {
    const student = await this.prisma.student.findUnique({ where: { id } });
    if (!student) {
      throw new NotFoundException(`Mahasiswa ${id} tidak ditemukan`);
    }
    if (student.ownerId !== user.id && user.role !== Role.admin) {
      throw new ForbiddenException('Anda tidak memiliki akses ke data ini');
    }
    return student;
  }

  async update(id: string, dto: UpdateStudentDto) {
    const data: Prisma.StudentUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.email !== undefined) data.email = dto.email.trim().toLowerCase();
    if (dto.major !== undefined) data.major = dto.major.trim();

    try {
      return await this.prisma.student.update({
        where: { id },
        data,
      });
    } catch (error) {
      this.handlePrismaError(error, { id, email: dto.email });
    }
  }

  async remove(id: string) {
    try {
      await this.prisma.student.delete({ where: { id } });
    } catch (error) {
      this.handlePrismaError(error, { id });
    }
  }
}
