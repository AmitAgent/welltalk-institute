/** For a problem with the whole form. Always present, so screen readers notice when the text arrives. */
export const FormError = ({ children }: { children?: string }) => (
  <div role="alert" className="font-semibold text-error empty:hidden">
    {children}
  </div>
);
