import { Body, Controller, Get, Inject, Post, Req } from '@nestjs/common';
import { postingIntentSchema } from '@mesigo/shared';
import { parseBody } from './errors';
import { Require, type RequestWithUser } from './guards';
import { PostingMapService } from './posting-map.service';

function actor(req: RequestWithUser) {
  if (!req.user) throw new Error('missing user');
  return req.user;
}

@Controller('posting-intents')
export class PostingIntentController {
  constructor(@Inject(PostingMapService) private readonly posting: PostingMapService) {}

  @Get()
  @Require('journal.read')
  list(@Req() req: RequestWithUser) {
    return this.posting.list(actor(req).companyId);
  }

  @Post()
  @Require('journal.post')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.posting.record(actor(req), parseBody(postingIntentSchema, body));
  }
}
