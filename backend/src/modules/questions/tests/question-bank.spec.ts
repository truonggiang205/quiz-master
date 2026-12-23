import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants.js';
import { QuestionsController } from '../questions.controller.js';
import { QuestionsService } from '../questions.service.js';

function setup(question: any, remainingWithSameImage = 0) {
  const repo = {
    findOneBy: vi.fn(async () => question),
    countBy: vi.fn(async () => remainingWithSameImage),
    delete: vi.fn(async () => ({ affected: 1 })),
    save: vi.fn(async (q: any) => q),
  };
  const upload = { deleteFileByUrl: vi.fn(async () => true) };
  const service = new QuestionsService(
    repo as any, { count: vi.fn() } as any, {} as any, {} as any, upload as any, {} as any,
  );
  return { repo, upload, service };
}

const bankQuestion = () => ({
  id: 'q-bank-1', quizId: null, isBank: true, teacherId: 't-1', type: 'SINGLE_CHOICE',
  content: 'cũ', options: [], imageUrl: 'https://res.cloudinary.com/x/upload/v1/a.png',
});

describe('Ngân hàng câu hỏi', () => {
  it('chủ sở hữu xóa và sửa được câu của mình', async () => {
    const { service, repo } = setup(bankQuestion());
    await expect(service.updateQuestion('q-bank-1', { content: 'mới' } as any, { id: 't-1', role: 'TEACHER' }))
      .resolves.toMatchObject({ content: 'mới' });
    await service.deleteQuestion('q-bank-1', { id: 't-1', role: 'TEACHER' });
    expect(repo.delete).toHaveBeenCalledWith({ id: 'q-bank-1' });
  });

  it('giáo viên khác không xóa hoặc sửa được', async () => {
    const { service, repo } = setup(bankQuestion());
    const other = { id: 't-2', role: 'TEACHER' };
    await expect(service.deleteQuestion('q-bank-1', other)).rejects.toThrow(ForbiddenException);
    await expect(service.updateQuestion('q-bank-1', {} as any, other)).rejects.toThrow(ForbiddenException);
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('chỉ xóa file ảnh khi không còn câu nào dùng chung', async () => {
    const shared = setup(bankQuestion(), 1);
    await shared.service.deleteQuestion('q-bank-1', { id: 't-1', role: 'TEACHER' });
    expect(shared.upload.deleteFileByUrl).not.toHaveBeenCalled();

    const last = setup(bankQuestion(), 0);
    await last.service.deleteQuestion('q-bank-1', { id: 't-1', role: 'TEACHER' });
    expect(last.upload.deleteFileByUrl).toHaveBeenCalledOnce();
  });
});

describe('Route của QuestionsController', () => {
  const pathOf = (method: keyof QuestionsController) =>
    Reflect.getMetadata(PATH_METADATA, QuestionsController.prototype[method]);

  it('các đường dẫn thay thế đều được đăng ký', () => {
    expect(pathOf('saveToBankFromExam')).toEqual(['questions/bank/from-exam', 'question-bank/from-exam']);
    expect(pathOf('updateQuestionInQuiz')).toEqual([
      'quizzes/:quizId/questions/:questionId', 'exams/:quizId/questions/:questionId',
    ]);
  });

  it('route /bulk đứng trước /:questionId', () => {
    const methods = Object.getOwnPropertyNames(QuestionsController.prototype);
    expect(methods.indexOf('bulkUpdateQuestions')).toBeLessThan(methods.indexOf('updateQuestionInQuiz'));
  });
});
