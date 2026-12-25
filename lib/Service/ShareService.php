<?php

declare(strict_types=1);

namespace OCA\Mud\Service;

use OCP\IDBConnection;
use OCP\IGroupManager;
use OCP\IUserManager;

class ShareService {
	public function __construct(
		private IDBConnection $db,
		private IUserManager $userManager,
		private IGroupManager $groupManager,
		private NoteService $notes,
	) {
	}

	public function listShares(string $noteId): array {
		$this->assertOwner($noteId);
		$qb = $this->db->getQueryBuilder();
		$qb->select('id', 'note_id', 'recipient', 'type', 'permission')
			->from('mud_note_shares')
			->where($qb->expr()->eq('note_id', $qb->createNamedParameter($noteId)))
			->orderBy('recipient', 'ASC');
		$rows = $qb->executeQuery()->fetchAll();

		return array_map(fn (array $row): array => $this->mapShare($row), $rows);
	}

	public function createShare(string $noteId, string $recipient, string $type, string $permission): array {
		$note = $this->assertOwner($noteId);
		$recipient = trim($recipient);

		if ($recipient === '') {
			throw new \InvalidArgumentException('Empfänger fehlt.');
		}
		if (!in_array($type, ['user', 'group'], true)) {
			throw new \InvalidArgumentException('Ungültiger Empfängertyp.');
		}
		if (!in_array($permission, ['read', 'edit'], true)) {
			throw new \InvalidArgumentException('Ungültige Berechtigung.');
		}
		if ($type === 'user' && $recipient === $note['owner']) {
			throw new \InvalidArgumentException('Die Notiz ist bereits mit dir geteilt.');
		}
		if ($type === 'user' && $this->userManager->get($recipient) === null) {
			throw new \InvalidArgumentException('Nextcloud-Benutzer nicht gefunden.');
		}
		if ($type === 'group' && $this->groupManager->get($recipient) === null) {
			throw new \InvalidArgumentException('Nextcloud-Gruppe nicht gefunden.');
		}

		$qb = $this->db->getQueryBuilder();
		$qb->select('id', 'note_id', 'recipient', 'type', 'permission')
			->from('mud_note_shares')
			->where($qb->expr()->eq('note_id', $qb->createNamedParameter($noteId)))
			->andWhere($qb->expr()->eq('type', $qb->createNamedParameter($type)))
			->andWhere($qb->expr()->eq('recipient', $qb->createNamedParameter($recipient)));
		$existing = $qb->executeQuery()->fetch();

		if ($existing !== false) {
			$qb = $this->db->getQueryBuilder();
			$qb->update('mud_note_shares')
				->set('permission', $qb->createNamedParameter($permission))
				->where($qb->expr()->eq('id', $qb->createNamedParameter((string)$existing['id'])));
			$qb->executeStatement();
			$existing['permission'] = $permission;

			return $this->mapShare($existing);
		}

		$id = bin2hex(random_bytes(16));
		$qb = $this->db->getQueryBuilder();
		$qb->insert('mud_note_shares')
			->values([
				'id' => $qb->createNamedParameter($id),
				'note_id' => $qb->createNamedParameter($noteId),
				'recipient' => $qb->createNamedParameter($recipient),
				'type' => $qb->createNamedParameter($type),
				'permission' => $qb->createNamedParameter($permission),
			]);
		$qb->executeStatement();

		return [
			'id' => $id,
			'note_id' => $noteId,
			'recipient' => $recipient,
			'type' => $type,
			'permission' => $permission,
		];
	}

	public function removeShare(string $noteId, string $shareId): void {
		$this->assertOwner($noteId);
		$qb = $this->db->getQueryBuilder();
		$qb->delete('mud_note_shares')
			->where($qb->expr()->eq('id', $qb->createNamedParameter($shareId)))
			->andWhere($qb->expr()->eq('note_id', $qb->createNamedParameter($noteId)));
		$qb->executeStatement();
	}

	private function assertOwner(string $noteId): array {
		$note = $this->notes->getNote($noteId);
		if ($note['permission'] !== 'owner') {
			throw new \RuntimeException('Nur der Besitzer kann Freigaben verwalten.');
		}

		return $note;
	}

	private function mapShare(array $row): array {
		return [
			'id' => (string)$row['id'],
			'note_id' => (string)$row['note_id'],
			'recipient' => (string)$row['recipient'],
			'type' => (string)$row['type'],
			'permission' => (string)$row['permission'],
		];
	}
}
