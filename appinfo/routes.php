<?php

declare(strict_types=1);

return [
	'routes' => [
		['name' => 'page#index', 'url' => '/', 'verb' => 'GET'],
		['name' => 'note#index', 'url' => '/api/notes', 'verb' => 'GET'],
		['name' => 'note#create', 'url' => '/api/notes', 'verb' => 'POST'],
		['name' => 'note#show', 'url' => '/api/notes/{id}', 'verb' => 'GET'],
		['name' => 'note#update', 'url' => '/api/notes/{id}', 'verb' => 'PUT'],
		['name' => 'note#destroy', 'url' => '/api/notes/{id}', 'verb' => 'DELETE'],
		['name' => 'share#index', 'url' => '/api/notes/{id}/shares', 'verb' => 'GET'],
		['name' => 'share#create', 'url' => '/api/notes/{id}/shares', 'verb' => 'POST'],
		['name' => 'share#destroy', 'url' => '/api/notes/{id}/shares/{shareId}', 'verb' => 'DELETE'],
	],
];
