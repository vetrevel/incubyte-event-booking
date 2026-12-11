import { NextFunction, Request, Response } from 'express';
import { EventService } from '../services/event.service';
import { createEventSchema } from '../validators/event.validator';

export class EventController {
  constructor(private readonly eventService: EventService) {}

  create = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const input = createEventSchema.parse(req.body);
      const event = await this.eventService.createEvent(input);
      res.status(201).json({ event });
    } catch (error) {
      next(error);
    }
  };

  list = async (
    _req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const events = await this.eventService.listUpcomingEvents();
      res.status(200).json({ events });
    } catch (error) {
      next(error);
    }
  };
}
