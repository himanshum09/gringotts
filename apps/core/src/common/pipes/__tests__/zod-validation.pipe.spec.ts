import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { ZodValidationPipe } from '../zod-validation.pipe';

describe('ZodValidationPipe', () => {
  const schema = z.object({
    email: z.email(),
    amount: z.coerce.number().positive(),
  });

  const pipe = new ZodValidationPipe(schema);

  it('returns parsed and coerced data for valid input', () => {
    const result = pipe.transform({ email: 'user@example.com', amount: '42.5' });

    expect(result).toEqual({
      email: 'user@example.com',
      amount: 42.5,
    });
  });

  it('throws BadRequestException with structured errors for invalid input', () => {
    expect(() => pipe.transform({ email: 'not-an-email', amount: -5 })).toThrow(
      BadRequestException,
    );

    try {
      pipe.transform({ email: 'not-an-email', amount: -5 });
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      const response = (err as BadRequestException).getResponse() as {
        message: string;
        errors: { path: string; message: string }[];
      };
      expect(response.message).toBe('Validation failed');
      expect(response.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: 'email' }),
          expect.objectContaining({ path: 'amount' }),
        ]),
      );
    }
  });
});
