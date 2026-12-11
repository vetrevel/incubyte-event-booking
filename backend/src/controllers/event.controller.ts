import { NextFunction, Request, Response } from 'express';
import { EventService } from '../services/event.service';
import {
  addSeatsSchema,
  createEventSchema,
  parseSearchEventsQuery,
  updateEventSchema,
} from '../validators/event.validator';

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

  search = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const filters = parseSearchEventsQuery(
        req.query as Record<string, unknown>,
      );
      const events = await this.eventService.searchEvents(filters);
      res.status(200).json({ events });
    } catch (error) {
      next(error);
    }
  };

  update = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const input = updateEventSchema.parse(req.body);
      const event = await this.eventService.updateEvent(
        String(req.params.id),
        input,
      );
      res.status(200).json({ event });
    } catch (error) {
      next(error);
    }
  };

  addSeats = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { seats } = addSeatsSchema.parse(req.body);
      const event = await this.eventService.addSeats(
        String(req.params.id),
        seats,
      );
      res.status(200).json({ event });
    } catch (error) {
      next(error);
    }
  };

  remove = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      await this.eventService.deleteEvent(String(req.params.id));
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };
}
