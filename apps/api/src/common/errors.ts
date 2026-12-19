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

/** The web app answers this with the Premium offer. */
export class PremiumRequiredError extends AppError {
  constructor(message = 'This is for Premium members.') {
    super('PREMIUM_REQUIRED', message, HttpStatus.PAYMENT_REQUIRED);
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
