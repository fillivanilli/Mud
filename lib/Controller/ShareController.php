<?php

declare(strict_types=1);

namespace OCA\Mud\Controller;

use OCA\Mud\Service\ShareService;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Controller;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;

class ShareController extends Controller {
	public function __construct(private IRequest $request, private ShareService $shares) {
		parent::__construct('mud', $request);
	}

	#[NoAdminRequired]
	public function index(string $id): DataResponse|JSONResponse {
		try {
			return new DataResponse($this->shares->listShares($id));
		} catch (\Throwable $e) {
			return $this->error($e);
		}
	}

	#[NoAdminRequired]
	public function create(string $id): DataResponse|JSONResponse {
		try {
			$recipient = (string)$this->request->getParam('recipient', '');
			$type = (string)$this->request->getParam('type', 'user');
			$permission = (string)$this->request->getParam('permission', 'read');
			$share = $this->shares->createShare($id, $recipient, $type, $permission);
			return new DataResponse($share, Http::STATUS_CREATED);
		} catch (\Throwable $e) {
			return $this->error($e);
		}
	}

	#[NoAdminRequired]
	public function destroy(string $id, string $shareId): DataResponse|JSONResponse {
		try {
			$this->shares->removeShare($id, $shareId);
			return new DataResponse(['success' => true]);
		} catch (\Throwable $e) {
			return $this->error($e);
		}
	}

	private function error(\Throwable $e): JSONResponse {
		if ($e instanceof \InvalidArgumentException) {
			return new JSONResponse(['error' => $e->getMessage()], Http::STATUS_BAD_REQUEST);
		}
		if ($e instanceof \RuntimeException) {
			return new JSONResponse(['error' => $e->getMessage()], Http::STATUS_NOT_FOUND);
		}

		return new JSONResponse(['error' => 'Interner Fehler.'], Http::STATUS_INTERNAL_SERVER_ERROR);
	}
}
