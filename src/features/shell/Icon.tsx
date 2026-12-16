/**
 * Draws an ionicons SVG inline. WebKit can leave <ion-icon> elements un-upgraded on a directly
 * loaded page, which hides the icon. The markup comes from the ionicons package, never from users.
 */
const Icon: React.FC<{ icon: string; slot?: string }> = ({ icon, slot }) => (
  <span
    className="app-icon"
    slot={slot}
    aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: icon.slice(icon.indexOf('<svg')) }}
  />
);

export default Icon;
