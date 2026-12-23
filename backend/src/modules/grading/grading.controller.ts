// ============================================================
// grading.controller.ts — REST endpoints for grading module
// ============================================================

import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { GradingService } from './grading.service.js';
import type { GradingUser } from './grading.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { GradeEssayDto, BulkGradeEssayDto, RubricDto } from './dto/grade-essay.dto.js';
import { TeacherReviewDto } from './dto/teacher-review.dto.js';

@ApiTags('Grading')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('grading')
export class GradingController {
  constructor(private readonly gradingService: GradingService) {}

  // ── Rubric endpoints ────────────────────────────────────────────────────

  @Post('rubrics')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Create or update rubric for a question' })
  @ApiResponse({ status: 201, description: 'Rubric saved successfully.' })
  upsertRubric(@Body() rubric: RubricDto, @CurrentUser() user: GradingUser) {
    return this.gradingService.upsertRubric(rubric, user);
  }

  @Get('rubrics/:questionId')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Get rubric for a question' })
  getRubric(@Param('questionId') questionId: string, @CurrentUser() user: GradingUser) {
    return this.gradingService.getRubric(questionId, user);
  }

  @Delete('rubrics/:questionId')
  @Roles('TEACHER')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete rubric for a question' })
  deleteRubric(@Param('questionId') questionId: string, @CurrentUser() user: GradingUser) {
    return this.gradingService.deleteRubric(questionId, user);
  }

  // ── Grading endpoints ───────────────────────────────────────────────────

  @Post('grade')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Auto-grade a single essay answer' })
  @ApiResponse({ status: 201, description: 'Grading result saved.' })
  gradeEssay(@Body() dto: GradeEssayDto, @CurrentUser() user: GradingUser) {
    return this.gradingService.gradeEssay(dto, user);
  }

  @Post('grade/bulk')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Auto-grade multiple essay answers in one request' })
  bulkGradeEssay(@Body() dto: BulkGradeEssayDto, @CurrentUser() user: GradingUser) {
    return this.gradingService.bulkGradeEssay(dto, user);
  }

  // ── Result retrieval ────────────────────────────────────────────────────

  @Get('results/:id')
  @Roles('TEACHER', 'STUDENT')
  @ApiOperation({ summary: 'Get a grading result by ID' })
  getResultById(@Param('id') id: string, @CurrentUser() user: GradingUser) {
    return this.gradingService.getResultById(id, user);
  }

  @Get('results/submission/:submissionId')
  @Roles('TEACHER', 'STUDENT')
  @ApiOperation({ summary: 'Get all grading results for a submission' })
  getResultsBySubmission(@Param('submissionId') submissionId: string, @CurrentUser() user: GradingUser) {
    return this.gradingService.getResultsBySubmission(submissionId, user);
  }

  @Get('results/question/:questionId')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Get all grading results for a question' })
  getResultsByQuestion(@Param('questionId') questionId: string, @CurrentUser() user: GradingUser) {
    return this.gradingService.getResultsByQuestion(questionId, user);
  }

  @Get('reviews/pending')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Get all results flagged for teacher review' })
  getPendingReviews(@CurrentUser() user: GradingUser) {
    return this.gradingService.getPendingReviews(user);
  }

  // ── Teacher review ──────────────────────────────────────────────────────

  @Patch('results/:id/review')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Teacher manually overrides an auto-graded result' })
  teacherReview(@Param('id') id: string, @Body() dto: TeacherReviewDto, @CurrentUser() user: GradingUser) {
    return this.gradingService.teacherReview(id, dto, user);
  }
}
