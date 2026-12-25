<?php

declare(strict_types=1);

namespace OCA\Mud\AppInfo;

use OCP\AppFramework\App;
use OCP\AppFramework\Bootstrap\IBootContext;
use OCP\AppFramework\Bootstrap\IBootstrap;
use OCP\AppFramework\Bootstrap\IRegistrationContext;

class Application extends App implements IBootstrap {
	public const APP_ID = 'mud';

	public function __construct(array $urlParams = []) {
		parent::__construct(self::APP_ID, $urlParams);
	}

	public function register(IRegistrationContext $context): void {
		$context->registerNavigationEntry([
			'id' => 'mud',
			'name' => 'Mud',
			'route' => 'mud.page.index',
			'order' => 10,
		]);
	}

	public function boot(IBootContext $context): void {
	}
}
