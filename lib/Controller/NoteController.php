<?php

declare(strict_types=1);

namespace OCA\Mud\Controller;

use OCA\Mud\Exception\ConflictException;
use OCA\Mud\Service\NoteService;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Controller;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;

class NoteController extends Controller {
	public function __construct(private IRequest $request, private NoteService $notes) {
		parent::__construct('mud', $request);
	}

	#[NoAdminRequired]
	public function index(): DataResponse|JSONResponse {
		try {
			return new DataResponse($this->notes->listNotes());
		} catch (\Throwable $e) {
			return $this->error($e);
		}
	}

	#[NoAdminRequired]
	public function create(): DataResponse|JSONResponse {
		try {
			$content = (string)$this->request->getParam('content', '');
			return new DataResponse($this->notes->createNote($content), Http::STATUS_CREATED);
		} catch (\Throwable $e) {
			return $this->error($e);
		}
	}

	#[NoAdminRequired]
	public function show(string $id): DataResponse|JSONResponse {
		try {
			return new DataResponse($this->notes->getNote($id));
		} catch (\Throwable $e) {
			return $this->error($e);
		}
	}

	#[NoAdminRequired]
	public function update(string $id): DataResponse|JSONResponse {
		try {
			$baseRevision = (int)$this->request->getParam('base_revision', 0);
			$content = (string)$this->request->getParam('content', '');
			return new DataResponse($this->notes->updateNote($id, $baseRevision, $content));
		} catch (\Throwable $e) {
			return $this->error($e);
		}
	}

	#[NoAdminRequired]
	public function destroy(string $id): DataResponse|JSONResponse {
		try {
			$this->notes->deleteNote($id);
			return new DataResponse(['success' => true]);
		} catch (\Throwable $e) {
			return $this->error($e);
		}
	}

	private function error(\Throwable $e): JSONResponse {
		if ($e instanceof ConflictException) {
			return new JSONResponse([
				'error' => $e->getMessage(),
				'note' => $e->getNote(),
			], Http::STATUS_CONFLICT);
		}
		if ($e instanceof \InvalidArgumentException) {
			return new JSONResponse(['error' => $e->getMessage()], Http::STATUS_BAD_REQUEST);
		}
		if ($e instanceof \RuntimeException) {
			return new JSONResponse(['error' => $e->getMessage()], Http::STATUS_NOT_FOUND);
		}

		return new JSONResponse(['error' => 'Interner Fehler.'], Http::STATUS_INTERNAL_SERVER_ERROR);
	}
}
