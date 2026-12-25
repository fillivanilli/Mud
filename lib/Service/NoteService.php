<?php

declare(strict_types=1);

namespace OCA\Mud\Service;

use OCA\Mud\Exception\ConflictException;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\DB\QueryBuilder\IQueryBuilder;
use OCP\IDBConnection;
use OCP\IGroupManager;
use OCP\IUserSession;

class NoteService {
	public function __construct(
		private IDBConnection $db,
		private IUserSession $userSession,
		private IGroupManager $groupManager,
		private ITimeFactory $timeFactory,
	) {
	}

	public function listNotes(): array {
		$userId = $this->currentUserId();
		$notes = [];

		foreach ($this->findNotesByOwner($userId) as $note) {
			$note['permission'] = 'owner';
			$notes[$note['id']] = $note;
		}

		foreach ($this->findSharesForRecipient($userId) as $share) {
			$noteId = $share['note_id'];
			if (isset($notes[$noteId]) && $notes[$noteId]['permission'] === 'owner') {
				continue;
			}

			$note = $this->findNote($noteId);
			if ($note === null) {
				continue;
			}

			if (!isset($notes[$noteId]) || ($notes[$noteId]['permission'] === 'read' && $share['permission'] === 'edit')) {
				$note['permission'] = $share['permission'];
				$notes[$noteId] = $note;
			}
		}

		$notes = array_values($notes);
		usort($notes, static fn (array $a, array $b): int => $b['updated_at'] <=> $a['updated_at']);

		return $notes;
	}

	public function getNote(string $id): array {
		$note = $this->findNote($id);
		if ($note === null) {
			throw new \RuntimeException('Notiz nicht gefunden.');
		}

		$permission = $this->permissionForNote($note, $this->currentUserId());
		if ($permission === null) {
			throw new \RuntimeException('Notiz nicht gefunden.');
		}

		$note['permission'] = $permission;

		return $note;
	}

	public function createNote(string $content): array {
		$userId = $this->currentUserId();
		$now = $this->timeFactory->getTime();
		$id = bin2hex(random_bytes(16));
		$qb = $this->db->getQueryBuilder();
		$qb->insert('mud_notes')
			->values([
				'id' => $qb->createNamedParameter($id),
				'owner' => $qb->createNamedParameter($userId),
				'content' => $qb->createNamedParameter($content),
				'revision' => $qb->createNamedParameter(1, IQueryBuilder::PARAM_INT),
				'created_at' => $qb->createNamedParameter($now, IQueryBuilder::PARAM_INT),
				'updated_at' => $qb->createNamedParameter($now, IQueryBuilder::PARAM_INT),
			]);
		$qb->executeStatement();

		return $this->getNote($id);
	}

	public function updateNote(string $id, int $baseRevision, string $content): array {
		$note = $this->getNote($id);
		if (!in_array($note['permission'], ['owner', 'edit'], true)) {
			throw new \RuntimeException('Keine Bearbeitungsberechtigung.');
		}
		if ($baseRevision !== $note['revision']) {
			throw new ConflictException($note);
		}

		$qb = $this->db->getQueryBuilder();
		$qb->update('mud_notes')
			->set('content', $qb->createNamedParameter($content))
			->set('revision', $qb->createNamedParameter($note['revision'] + 1, IQueryBuilder::PARAM_INT))
			->set('updated_at', $qb->createNamedParameter($this->timeFactory->getTime(), IQueryBuilder::PARAM_INT))
			->where($qb->expr()->eq('id', $qb->createNamedParameter($id)));
		$qb->executeStatement();

		return $this->getNote($id);
	}

	public function deleteNote(string $id): void {
		$note = $this->getNote($id);
		if ($note['permission'] !== 'owner') {
			throw new \RuntimeException('Nur der Besitzer kann die Notiz löschen.');
		}

		$qb = $this->db->getQueryBuilder();
		$qb->delete('mud_note_shares')
			->where($qb->expr()->eq('note_id', $qb->createNamedParameter($id)));
		$qb->executeStatement();

		$qb = $this->db->getQueryBuilder();
		$qb->delete('mud_notes')
			->where($qb->expr()->eq('id', $qb->createNamedParameter($id)));
		$qb->executeStatement();
	}

	private function findNote(string $id): ?array {
		$qb = $this->db->getQueryBuilder();
		$qb->select('*')
			->from('mud_notes')
			->where($qb->expr()->eq('id', $qb->createNamedParameter($id)));
		$row = $qb->executeQuery()->fetch();

		return $row === false ? null : $this->mapNote($row);
	}

	private function findNotesByOwner(string $owner): array {
		$qb = $this->db->getQueryBuilder();
		$qb->select('*')
			->from('mud_notes')
			->where($qb->expr()->eq('owner', $qb->createNamedParameter($owner)));

		return array_map(fn (array $row): array => $this->mapNote($row), $qb->executeQuery()->fetchAll());
	}

	private function findSharesForRecipient(string $userId): array {
		$groups = $this->groupManager->getUserGroupIds($userId);
		$qb = $this->db->getQueryBuilder();
		$conditions = [
			$qb->expr()->andX(
				$qb->expr()->eq('type', $qb->createNamedParameter('user')),
				$qb->expr()->eq('recipient', $qb->createNamedParameter($userId)),
			),
		];

		if ($groups !== []) {
			$conditions[] = $qb->expr()->andX(
				$qb->expr()->eq('type', $qb->createNamedParameter('group')),
				$qb->expr()->in('recipient', $qb->createNamedParameter($groups, IQueryBuilder::PARAM_STR_ARRAY)),
			);
		}

		$qb->select('id', 'note_id', 'recipient', 'type', 'permission')
			->from('mud_note_shares')
			->where(count($conditions) === 1 ? $conditions[0] : $qb->expr()->orX(...$conditions));
		$rows = $qb->executeQuery()->fetchAll();

		return array_map(static fn (array $row): array => [
			'id' => (string)$row['id'],
			'note_id' => (string)$row['note_id'],
			'recipient' => (string)$row['recipient'],
			'type' => (string)$row['type'],
			'permission' => (string)$row['permission'],
		], $rows);
	}

	private function permissionForNote(array $note, string $userId): ?string {
		if ($note['owner'] === $userId) {
			return 'owner';
		}

		$permission = null;
		foreach ($this->findSharesForRecipient($userId) as $share) {
			if ($share['note_id'] !== $note['id']) {
				continue;
			}
			if ($share['permission'] === 'edit') {
				return 'edit';
			}
			$permission = 'read';
		}

		return $permission;
	}

	private function currentUserId(): string {
		$user = $this->userSession->getUser();
		if ($user === null) {
			throw new \RuntimeException('Nicht angemeldet.');
		}

		return $user->getUID();
	}

	private function mapNote(array $row): array {
		return [
			'id' => (string)$row['id'],
			'owner' => (string)$row['owner'],
			'content' => (string)$row['content'],
			'revision' => (int)$row['revision'],
			'created_at' => (int)$row['created_at'],
			'updated_at' => (int)$row['updated_at'],
		];
	}
}
