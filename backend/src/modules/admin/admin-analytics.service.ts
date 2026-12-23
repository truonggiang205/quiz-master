import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { And, LessThan, MoreThanOrEqual, Repository } from 'typeorm';
import { UserEntity } from '../../entities/user.entity.js';
import { QuizEntity } from '../../entities/quiz.entity.js';
import { SubmissionEntity } from '../../entities/submission.entity.js';
import { vietnamToday } from '../../common/utils/vietnam-date.util.js';

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class AdminAnalyticsService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(QuizEntity)
    private readonly quizRepo: Repository<QuizEntity>,
    @InjectRepository(SubmissionEntity)
    private readonly submissionRepo: Repository<SubmissionEntity>,
  ) {}

  async getDashboardAnalytics() {
    const totalTeachers = await this.userRepo.countBy({ role: 'TEACHER' });
    const totalStudents = await this.userRepo.countBy({ role: 'STUDENT' });
    const totalQuizzes = await this.quizRepo.count();
    const totalSubmissions = await this.submissionRepo.count();

    // Average on the 10-point scale; raw scores depend on each quiz's own total
    const averageScore = ((await this.submissionRepo.average('percentage')) ?? 0) / 10;

    // Submissions per day (Vietnam time) for the last 7 days
    const now = Date.now();
    const trend = await Promise.all(
      [6, 5, 4, 3, 2, 1, 0].map(async (daysAgo) => {
        const day = vietnamToday(new Date(now - daysAgo * DAY_MS));
        const start = new Date(`${day}T00:00:00+07:00`);
        const submissions = await this.submissionRepo.countBy({
          createdAt: And(MoreThanOrEqual(start), LessThan(new Date(start.getTime() + DAY_MS))),
        });
        return { name: day, submissions };
      }),
    );

    return {
      stats: {
        totalUsers: totalTeachers + totalStudents,
        totalTeachers,
        totalStudents,
        totalQuizzes,
        totalSubmissions,
        averageScore: Number(averageScore.toFixed(1))
      },
      charts: {
        activityTrend: trend
      }
    };
  }
}
