import * as migration_20261108_001643_initial from './20261108_001643_initial';
import * as migration_20261108_001700_search_index from './20261108_001700_search_index';
import * as migration_20261108_064756_fatwa_credits from './20261108_064756_fatwa_credits';
import * as migration_20261108_092718_staff_passwords from './20261108_092718_staff_passwords';
import * as migration_20261113_151800_subscriber_names from './20261113_151800_subscriber_names';
import * as migration_20261126_145643_add_confirm_sent_at from './20261126_145643_add_confirm_sent_at';
import * as migration_20261127_181356_live_class_details from './20261127_181356_live_class_details';
import * as migration_20261127_191613_recording_choice_drop_feed from './20261127_191613_recording_choice_drop_feed';
import * as migration_20261127_193943_live_questions from './20261127_193943_live_questions';
import * as migration_20261128_213606_readiness from './20261128_213606_readiness';
import * as migration_20261129_060940_matchmaking from './20261129_060940_matchmaking';
import * as migration_20261210_071017_trust_questions_books from './20261210_071017_trust_questions_books';
import * as migration_20261212_162929_fatwa_library from './20261212_162929_fatwa_library';
import * as migration_20261216_040424_class_series from './20261216_040424_class_series';
import * as migration_20261216_045130_class_covers from './20261216_045130_class_covers';
import * as migration_20261216_093000_presence from './20261216_093000_presence';
import * as migration_20261218_021134_sources_translator from './20261218_021134_sources_translator';
import * as migration_20261219_074730_remove_fatwa_versions from './20261219_074730_remove_fatwa_versions';

export const migrations = [
  {
    up: migration_20261108_001643_initial.up,
    down: migration_20261108_001643_initial.down,
    name: '20261108_001643_initial',
  },
  {
    up: migration_20261108_001700_search_index.up,
    down: migration_20261108_001700_search_index.down,
    name: '20261108_001700_search_index',
  },
  {
    up: migration_20261108_064756_fatwa_credits.up,
    down: migration_20261108_064756_fatwa_credits.down,
    name: '20261108_064756_fatwa_credits',
  },
  {
    up: migration_20261108_092718_staff_passwords.up,
    down: migration_20261108_092718_staff_passwords.down,
    name: '20261108_092718_staff_passwords',
  },
  {
    up: migration_20261113_151800_subscriber_names.up,
    down: migration_20261113_151800_subscriber_names.down,
    name: '20261113_151800_subscriber_names',
  },
  {
    up: migration_20261126_145643_add_confirm_sent_at.up,
    down: migration_20261126_145643_add_confirm_sent_at.down,
    name: '20261126_145643_add_confirm_sent_at',
  },
  {
    up: migration_20261127_181356_live_class_details.up,
    down: migration_20261127_181356_live_class_details.down,
    name: '20261127_181356_live_class_details',
  },
  {
    up: migration_20261127_191613_recording_choice_drop_feed.up,
    down: migration_20261127_191613_recording_choice_drop_feed.down,
    name: '20261127_191613_recording_choice_drop_feed',
  },
  {
    up: migration_20261127_193943_live_questions.up,
    down: migration_20261127_193943_live_questions.down,
    name: '20261127_193943_live_questions',
  },
  {
    up: migration_20261128_213606_readiness.up,
    down: migration_20261128_213606_readiness.down,
    name: '20261128_213606_readiness',
  },
  {
    up: migration_20261129_060940_matchmaking.up,
    down: migration_20261129_060940_matchmaking.down,
    name: '20261129_060940_matchmaking',
  },
  {
    up: migration_20261210_071017_trust_questions_books.up,
    down: migration_20261210_071017_trust_questions_books.down,
    name: '20261210_071017_trust_questions_books',
  },
  {
    up: migration_20261212_162929_fatwa_library.up,
    down: migration_20261212_162929_fatwa_library.down,
    name: '20261212_162929_fatwa_library',
  },
  {
    up: migration_20261216_040424_class_series.up,
    down: migration_20261216_040424_class_series.down,
    name: '20261216_040424_class_series',
  },
  {
    up: migration_20261216_045130_class_covers.up,
    down: migration_20261216_045130_class_covers.down,
    name: '20261216_045130_class_covers',
  },
  {
    up: migration_20261216_093000_presence.up,
    down: migration_20261216_093000_presence.down,
    name: '20261216_093000_presence',
  },
  {
    up: migration_20261218_021134_sources_translator.up,
    down: migration_20261218_021134_sources_translator.down,
    name: '20261218_021134_sources_translator',
  },
  {
    up: migration_20261219_074730_remove_fatwa_versions.up,
    down: migration_20261219_074730_remove_fatwa_versions.down,
    name: '20261219_074730_remove_fatwa_versions'
  },
];
