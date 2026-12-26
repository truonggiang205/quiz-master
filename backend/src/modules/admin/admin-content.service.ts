import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QuizEntity } from '../../entities/quiz.entity.js';
import { QuestionEntity } from '../../entities/question.entity.js';
import { UserEntity } from '../../entities/user.entity.js';
import { QuizzesService } from '../quizzes/quizzes.service.js';
import { likeAny } from '../../common/utils/search.util.js';

@Injectable()
export class AdminContentService {
  constructor(
    @InjectRepository(QuizEntity)
    private readonly quizRepo: Repository<QuizEntity>,
    @InjectRepository(QuestionEntity)
    private readonly questionRepo: Repository<QuestionEntity>,
    private readonly quizzesService: QuizzesService,
  ) {}

  async getAllQuizzes(search?: string) {
    const qb = this.quizRepo.createQueryBuilder('quiz')
      .orderBy('quiz.createdAt', 'DESC');

    if (search) {
      qb.andWhere(likeAny(['quiz.title'], 'search'), { search: `%${search}%` });
    }

    const quizzes = await qb.getMany();

    // Attach questions count and teacher info for each quiz
    const result = await Promise.all(
      quizzes.map(async (q) => {
        const questionsCount = await this.questionRepo.countBy({ quizId: q.id });
        const teacher = await this.quizRepo.manager.findOneBy(UserEntity, { id: q.teacherId });
        return {
          ...q,
          questionsCount,
          teacherName: teacher ? (teacher as any).name : 'Unknown',
          teacherEmail: teacher ? (teacher as any).email : '',
        };
      })
    );

    return result;
  }

  async deleteQuiz(id: string) {
    // Shared with the teacher flow so questions, attempts and submissions go too.
    await this.quizzesService.deleteQuiz(id, { role: 'ADMIN' });
    return { id, message: 'Đã xóa bài thi thành công' };
  }
}
