<?php

declare(strict_types=1);

namespace OCA\Mud\Migration;

use Closure;
use OCP\DB\ISchemaWrapper;
use OCP\Migration\IOutput;
use OCP\Migration\SimpleMigrationStep;

class Version000101Date20260101000000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		$schema = $schemaClosure();

		if (!$schema->hasTable('mud_notes')) {
			$table = $schema->createTable('mud_notes');
			$table->addColumn('id', 'string', ['notnull' => true, 'length' => 32]);
			$table->addColumn('owner', 'string', ['notnull' => true, 'length' => 64]);
			$table->addColumn('content', 'text', ['notnull' => true]);
			$table->addColumn('revision', 'integer', ['notnull' => true, 'default' => 1]);
			$table->addColumn('created_at', 'integer', ['notnull' => true]);
			$table->addColumn('updated_at', 'integer', ['notnull' => true]);
			$table->setPrimaryKey(['id']);
			$table->addIndex(['owner'], 'mud_notes_owner');
		}

		if (!$schema->hasTable('mud_note_shares')) {
			$table = $schema->createTable('mud_note_shares');
			$table->addColumn('id', 'string', ['notnull' => true, 'length' => 32]);
			$table->addColumn('note_id', 'string', ['notnull' => true, 'length' => 32]);
			$table->addColumn('recipient', 'string', ['notnull' => true, 'length' => 64]);
			$table->addColumn('type', 'string', ['notnull' => true, 'length' => 10]);
			$table->addColumn('permission', 'string', ['notnull' => true, 'length' => 10]);
			$table->setPrimaryKey(['id']);
			$table->addUniqueIndex(['note_id', 'type', 'recipient'], 'mud_note_share_unique');
			$table->addIndex(['note_id'], 'mud_note_shares_note');
		}

		return $schema;
	}
}
