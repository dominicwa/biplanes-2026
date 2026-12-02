// gfx.h: interface for the gfx class.
//
//////////////////////////////////////////////////////////////////////

#if !defined(AFX_GFX_H__7DEDF9F6_E540_45CA_B4F5_20E59850024F__INCLUDED_)
#define AFX_GFX_H__7DEDF9F6_E540_45CA_B4F5_20E59850024F__INCLUDED_

#if _MSC_VER > 1000
#pragma once
#endif // _MSC_VER > 1000

const double PI = 3.1415927;
const double DEG_TO_RAD = PI / 180.0;

#include "SDL.h"

struct gfx_props
{
	double	direction;			// Direction the image moves in.

	int		turn_delay;			// The # calls to NextFrame or PrevFrame before it implements. [Lower = Faster Turn]
	int		turn_counter;		// The counter to the above.

	int		distance_delay;		// The # calls to MoveInDirection before it implements. [Lower = Faster Movement, If = max_d_delay then ALLSTOP]
	int		max_distance_delay; // Highest value of distance_delay allowed. [Slowest movement possible]
	int		min_distance_delay; // Lowest value of distance_delay allowed. [Fastest movement possible]
	int		distance_counter;	// The counter to the distance_delay.
	int		distance_moved;		// The distance moved (pixels). [Lower = smoother graphics but should be >= Numframes/4]

	int		vel_delay;			// The # calls of MoveFaster or MoveSlower before it implements. [Lower = Greater Acceleration]
	int		vel_counter;		// The counter to the above.
	int		vel_amount;			// Scale of acceleration (keep at one 1 reckon).
};

struct gfx_polygon
{
	int	coords[4][2];
};

class gfx  
{

public:

	gfx(SDL_Surface *surface);
	virtual ~gfx();

	void LoadPicture(char *filename);
	void LoadPictureSet(char *filename, int f_horiz, int f_vert);

	void BuildRectBounds();

	void SetDrawTransCol(int r, int g, int b);	// Set the transparency colour in all frames of the Picture array.
	void SetTransparency(unsigned int amount);
	void SetPosition(int x, int y);				// Set the position of the image.
	
	void SetFrame(int number);
	void SetFramebyAngle(double angle);
	void NextFrame();
	void PrevFrame();
	void MoveInDirection();
	void ApplyGravity();
	void MoveFaster();
	void MoveSlower();

	void RestoreOriginal();
	void BackupDrawSurface();
	void DrawPicture();
	void UpdateDrawSurface();

	void Draw();				// Draw the current frame onto a surface.
	void Clear();

	int	 GetCurrFrame();
	int	 GetNumFrames();

	gfx_props	properties;		// Properties (From gfxprops.h).
	gfx_polygon *bounds;

protected:

private:

	double		 PerpAngle(int check_x, int check_y, int x1, int y1, int x2, int y2); 

	SDL_Surface  **picture;		// Array of image frame surfaces.
	SDL_Surface  *draw_surface;	// Surface the image is drawn on.
	SDL_Surface  *original;		// Storage surface.
	SDL_Surface	 *wrap_orig;	// Storage for original surface at wrap_pos.

	SDL_Rect	 curr_pos;		// Image position on the screen.
	SDL_Rect	 new_pos;		// New position after a move.
	SDL_Rect	 real_pos;		// Including outside boundaries.
	SDL_Rect	 clip_area;		// Clip area of new_pos.

	int			 num_frames;	// Number of frames in the Picture image array.
	int			 curr_frame;	// Current frame.

	bool		 pic_loaded;

};

#endif // !defined(AFX_GFX_H__7DEDF9F6_E540_45CA_B4F5_20E59850024F__INCLUDED_)
