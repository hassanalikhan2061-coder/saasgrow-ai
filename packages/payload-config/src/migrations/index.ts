import * as migration_20260812_072443_initial from './20260812_072443_initial';
import * as migration_20260816_094628_posts from './20260816_094628_posts';

export const migrations = [
  {
    up: migration_20260812_072443_initial.up,
    down: migration_20260812_072443_initial.down,
    name: '20260812_072443_initial',
  },
  {
    up: migration_20260816_094628_posts.up,
    down: migration_20260816_094628_posts.down,
    name: '20260816_094628_posts'
  },
];
