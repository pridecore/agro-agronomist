// У портфоліо демо відкривається на сайті розробника, і посилання «← Сайт розробника» веде до кейсів.
// В окремому проєкті воно веде на профіль з усіма проєктами.
const PORTFOLIO = "https://github.com/pridecore";

export function Link({ href: _href, ...props }: React.ComponentProps<"a"> & { href: string }) {
  return <a href={PORTFOLIO} {...props} />;
}
