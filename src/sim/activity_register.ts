// The modules world.ts used to import only so they would register their handlers.
// Importing this module runs that registration once. Calling registerActivities again does nothing.
import './act_resource';
import './act_build';
import './act_farm';
import './act_production';
import './meals';
import './welfare';
import './leaving_home';
import './act_misc';
import './social';

let registered = false;

export function registerActivities(): void {
  if (registered) return;
  registered = true;
}
