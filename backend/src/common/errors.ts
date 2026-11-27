import { HttpException, HttpStatus } from '@nestjs/common';

/** Domain error with a stable machine-readable code for web + mobile clients. */
export class AppError extends HttpException {
  constructor(
    public readonly code: string,
    message: string,
    status: HttpStatus,
  ) {
    super({ code, message }, status);
  }
}

export class InsufficientCreditsError extends AppError {
  constructor(required: number, balance?: number) {
    super(
      'INSUFFICIENT_CREDITS',
      balance === undefined
        ? `You need ${required} credit${required === 1 ? '' : 's'} for this. Top up to continue.`
        : `You need ${required} credit${required === 1 ? '' : 's'} but have ${balance}. Top up to continue.`,
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}

export class AgeConfirmationRequiredError extends AppError {
  constructor() {
    super('AGE_CONFIRMATION_REQUIRED', 'Please confirm you are 18 or older to continue.', HttpStatus.FORBIDDEN);
  }
}

export class BusyError extends AppError {
  constructor(message = 'Another request is in progress. Please try again.') {
    super('BUSY', message, HttpStatus.CONFLICT);
  }
}
