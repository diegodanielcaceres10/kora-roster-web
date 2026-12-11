// What can go wrong with an image, as a code the screen turns into a text of the language.
export type BrandImageProblemCode =
  | 'unsupported_type'
  | 'source_too_large'
  | 'unreadable'
  | 'too_heavy'
  | 'not_pro'
  | 'config_mismatch'
  | 'upload_failed'
  | 'save_failed'
  | 'remove_failed';

export class BrandImageProblem extends Error {
  constructor(readonly code: BrandImageProblemCode) {
    super(code);
    this.name = 'BrandImageProblem';
  }
}
