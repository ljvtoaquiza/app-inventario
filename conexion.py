from supabase import create_client, Client

URL = "https://eptlkgfspvsigyagbgif.supabase.co"
KEY = 'sb_publishable_6kKk_OaNp3CQiIzhBVeTNQ_upvfV1sd'

supabase: Client = create_client(URL, KEY)

# 1. LEER todos los productos

def obtener_productos():
    respuesta = supabase.table("productos").select("*").execute()
    return respuesta.data

# 2. CREAR un producto nuevo
def crear_producto(nombre, categoria, cantidad, stock_minimo, p_compra, p_venta, fecha_cad):
    nuevo = {
        "nombre": nombre,
        "categoria": categoria,
        "cantidad": str(cantidad),
        "stockMinimo": str(stock_minimo),
        "precioCompra": str(p_compra),
        "precioVenta": str(p_venta),
        "fechaCaducidad": fecha_cad
    }
    respuesta = supabase.table("productos").insert(nuevo).execute()
    return respuesta.data

# 3. ACTUALIZAR un producto por su ID
def actualizar_cantidad(producto_id, nueva_cantidad):
    respuesta = (
        supabase.table("productos")
        .update({"cantidad": str(nueva_cantidad)})
        .eq("id", producto_id)
        .execute()
    )
    return respuesta.data

# 4. ELIMINAR un producto por su ID
def eliminar_producto(producto_id):
    respuesta = supabase.table("productos").delete().eq("id", producto_id).execute()
    return respuesta.data

# --- PRUEBA RÁPIDA ---
if __name__ == "__main__":
    print("Productos actuales:")
    for p in obtener_productos():
        print(p)