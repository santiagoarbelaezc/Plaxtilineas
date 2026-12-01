<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('pedidos', 'factura_electronica_url')) {
            Schema::table('pedidos', function (Blueprint $table) {
                $table->string('factura_electronica_url', 500)->nullable()->after('evidencia_entrega_url');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('pedidos', 'factura_electronica_url')) {
            Schema::table('pedidos', function (Blueprint $table) {
                $table->dropColumn('factura_electronica_url');
            });
        }
    }
};
