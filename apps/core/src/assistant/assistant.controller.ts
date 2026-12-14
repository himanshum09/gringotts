import type { UserId } from '@fin-folio/db';
import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  AssistantService,
  type AssistantChatResponse,
  type AssistantStatusResponse,
} from './assistant.service';
import { chatRequestSchema, type ChatRequestDto } from './dto/chat.dto';

@Controller('assistant')
@UseGuards(SessionAuthGuard)
export class AssistantController {
  constructor(private readonly assistantService: AssistantService) {}

  @Get('status')
  getStatus(): AssistantStatusResponse {
    return this.assistantService.getStatus();
  }

  @Post('chat')
  @HttpCode(HttpStatus.OK)
  chat(
    @CurrentUser('id') userId: UserId,
    @Body(new ZodValidationPipe(chatRequestSchema)) body: ChatRequestDto,
  ): Promise<AssistantChatResponse> {
    return this.assistantService.chat(userId, body);
  }
}
