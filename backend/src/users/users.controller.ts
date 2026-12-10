import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import type {
  IPaginatedHistoryResponse,
  IUserStatsResponse,
} from '../../../shared/interfaces/users.interface';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import type { IAuthenticatedRequest } from '../common/interfaces/common.interface';
import { HistoryQueryDto } from './dto/history-query.dto';
import type { IUserMeResponse } from './interfaces/users.interface';
import { UsersService } from './users.service';

@Controller('api/users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  getMe(@Req() req: IAuthenticatedRequest): Promise<IUserMeResponse> {
    return this.usersService.getMe(req.user.id);
  }

  @Get('me/history')
  getHistory(
    @Req() req: IAuthenticatedRequest,
    @Query() query: HistoryQueryDto,
  ): Promise<IPaginatedHistoryResponse> {
    return this.usersService.getHistory(req.user.id, query.page, query.limit);
  }

  @Get('me/stats')
  getStats(@Req() req: IAuthenticatedRequest): Promise<IUserStatsResponse> {
    return this.usersService.getStats(req.user.id);
  }
}
